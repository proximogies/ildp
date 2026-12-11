import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { isReviewer, fail, scopedAssociationIds, audit, notify, userName } from '../ilm/access.js';

const router = Router();
router.use(authenticate);
const manageRounds = requireRole('super_admin', 'program_manager');

// A round's definition is immutable once any LQoR assessment in it has been approved.
async function updateRound(id, data, userId) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM assessment_rounds WHERE id = ${id} FOR UPDATE`;
    const round = await tx.assessmentRound.findUniqueOrThrow({ where: { id } });
    const approved = await tx.lqorAssessment.count({ where: { roundId: id, status: 'approved' } });
    const changesDefinition = ['title', 'description', 'period', 'roundType', 'startDate', 'endDate']
      .some(k => data[k] !== undefined && String(data[k]) !== String(round[k]));
    if (approved && (changesDefinition || (data.status && !['closed', 'archived', round.status].includes(data.status)))) {
      fail('The round definition is locked after an LQoR assessment in it has been approved.', 409);
    }
    if ((data.startDate ?? round.startDate) > (data.endDate ?? round.endDate)) fail('The round end date must follow the start date.');
    const updated = await tx.assessmentRound.update({ where: { id }, data });
    await audit(tx, userId, 'update', 'assessment_round', id, round, data);
    return updated;
  });
}

const include = {
  createdBy: userName,
  participants: { include: { association: { select: { id: true, name: true, entryPathway: true, leadershipEstablishedAt: true } }, facilitator: userName } },
  _count: { select: { lqorAssessments: true } },
};

// GET /api/assessment-rounds
router.get('/', async (req, res) => {
  const where = { ...(req.query.status && { status: req.query.status }) };
  if (!isReviewer(req.user)) {
    const ids = await scopedAssociationIds(req.user);
    where.OR = [{ participants: { some: { associationId: { in: ids } } } }, { status: 'active' }];
  }
  const rounds = await prisma.assessmentRound.findMany({ where, include, orderBy: { startDate: 'desc' } });
  res.json({ success: true, data: rounds });
});

const parseDates = b => {
  const out = {};
  if (b.startDate !== undefined) out.startDate = new Date(b.startDate);
  if (b.endDate !== undefined) out.endDate = new Date(b.endDate);
  return out;
};

// POST /api/assessment-rounds — Program Manager
router.post('/', manageRounds, [body('title').notEmpty(), body('startDate').isISO8601(), body('endDate').isISO8601()], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
  const { title, description, period, roundType = 'baseline' } = req.body;
  if (!['baseline', 'reassessment'].includes(roundType)) fail('Select a valid round type.');
  const dates = parseDates(req.body);
  if (dates.startDate > dates.endDate) fail('The round end date must follow the start date.');
  const round = await prisma.assessmentRound.create({
    data: { title, description, period: period || null, roundType, ...dates, createdById: req.user.id }, include,
  });
  await audit(null, req.user.id, 'create', 'assessment_round', round.id, null, { title, period, roundType });
  res.status(201).json({ success: true, data: round });
});

// GET /api/assessment-rounds/:id
router.get('/:id', async (req, res) => {
  const round = await prisma.assessmentRound.findUniqueOrThrow({
    where: { id: req.params.id },
    include: { ...include, lqorAssessments: { include: { association: { select: { id: true, name: true } }, result: { select: { totalScore: true, rbetStage: true } } } } },
  });
  res.json({ success: true, data: round });
});

// PUT /api/assessment-rounds/:id
router.put('/:id', manageRounds, async (req, res) => {
  const data = {};
  for (const k of ['title', 'description', 'period', 'roundType', 'status']) if (req.body[k] !== undefined) data[k] = req.body[k];
  const round = await updateRound(req.params.id, { ...data, ...parseDates(req.body) }, req.user.id);
  res.json({ success: true, data: round });
});

router.post('/:id/activate', manageRounds, async (req, res) => {
  const round = await updateRound(req.params.id, { status: 'active' }, req.user.id);
  const participants = await prisma.roundParticipant.findMany({ where: { roundId: round.id } });
  await notify(null, participants.map(p => p.facilitatorId), {
    title: 'Assessment round activated', message: `${round.title} is now active. Assessments can be started for your associations.`,
    type: 'round_activated', relatedModel: 'AssessmentRound', relatedId: round.id,
  });
  res.json({ success: true, data: round });
});

router.post('/:id/close', manageRounds, async (req, res) => {
  const round = await updateRound(req.params.id, { status: 'closed' }, req.user.id);
  res.json({ success: true, data: round });
});

// PUT /api/assessment-rounds/:id/participants — participating associations,
// assigned facilitators and assessment deadlines.
router.put('/:id/participants', manageRounds, async (req, res) => {
  const list = Array.isArray(req.body.participants) ? req.body.participants : fail('Provide the participating associations.');
  const round = await prisma.assessmentRound.findUniqueOrThrow({ where: { id: req.params.id } });
  if (['closed', 'archived'].includes(round.status)) fail('Participants cannot change on a closed round.', 409);
  const ids = list.map(p => p.associationId);
  if (new Set(ids).size !== ids.length) fail('Each association can participate once per round.');
  const associations = await prisma.association.findMany({ where: { id: { in: ids }, deletedAt: null }, include: { registration: true } });
  if (associations.length !== ids.length) fail('Select valid associations.');
  const unregistered = associations.filter(a => !a.registration);
  if (unregistered.length) fail(`Complete registration first for: ${unregistered.map(a => a.name).join(', ')}.`);
  const facilitatorIds = [...new Set(list.map(p => p.facilitatorId).filter(Boolean))];
  const validFacilitators = await prisma.user.count({ where: { id: { in: facilitatorIds }, userRoles: { some: { role: { code: { in: ['facilitator', 'association_leader', 'program_manager', 'super_admin'] } } } } } });
  if (validFacilitators !== facilitatorIds.length) fail('Assigned facilitators must be facilitators or association leaders.');
  const withAssessments = await prisma.lqorAssessment.findMany({ where: { roundId: round.id }, select: { associationId: true } });
  const removing = withAssessments.filter(a => !ids.includes(a.associationId));
  if (removing.length) fail('Associations with an assessment in this round cannot be removed.', 409);
  await prisma.$transaction([
    prisma.roundParticipant.deleteMany({ where: { roundId: round.id, associationId: { notIn: ids } } }),
    ...list.map(p => prisma.roundParticipant.upsert({
      where: { roundId_associationId: { roundId: round.id, associationId: p.associationId } },
      update: { facilitatorId: p.facilitatorId || null, deadline: p.deadline ? new Date(p.deadline) : null },
      create: { roundId: round.id, associationId: p.associationId, facilitatorId: p.facilitatorId || null, deadline: p.deadline ? new Date(p.deadline) : null },
    })),
  ]);
  await audit(null, req.user.id, 'set_participants', 'assessment_round', round.id, null, { participants: list });
  const updated = await prisma.assessmentRound.findUniqueOrThrow({ where: { id: round.id }, include });
  res.json({ success: true, data: updated });
});

export default router;
