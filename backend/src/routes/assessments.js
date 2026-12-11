// LQoR assessments (Component One). The assessment is the parent record for Table 1,
// Table 2, Tables 4A–4E responses, evidence, calculations, reviewer status and result.
import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import {
  isStaff, isReviewer, isFieldUser, fail, scopedAssociationIds, assertAssociationAccess,
  audit, notify, usersWithRoles, userName,
} from '../ilm/access.js';
import { validateAssessment, computeResult } from '../ilm/scoring.js';
import { runDiagnosis } from '../ilm/runDiagnosis.js';
import { TABLE1, ITEMS, YOUTH_MIN_AGE, YOUTH_MAX_AGE } from '../ilm/instrument.js';

const router = Router();
router.use(authenticate);

const T1_INT = [...TABLE1.members, ...TABLE1.pwd, ...TABLE1.leaders].map(f => f.key).concat(['youthAgeMin', 'youthAgeMax']);
const T1_TEXT = ['associationName', 'associationType', 'selectionMethod', 'selectionMethodOther'];
const EDITABLE = ['draft', 'flagged'];

const listInclude = {
  association: { select: { id: true, name: true, state: true, entryPathway: true } },
  round: { select: { id: true, title: true, roundType: true, endDate: true, status: true } },
  assignedTo: userName,
  result: { select: { totalScore: true, band: true, rbetStage: true } },
};

async function load(id) {
  return prisma.lqorAssessment.findUniqueOrThrow({
    where: { id },
    include: {
      ...listInclude,
      association: { include: { registration: true } },
      positions: { orderBy: { sortOrder: 'asc' } },
      responses: { orderBy: { indicatorNo: 'asc' } },
    },
  });
}

async function assertView(user, a) {
  if (isReviewer(user) || a.assignedToId === user.id) return;
  await assertAssociationAccess(user, a.associationId);
}

function canEdit(user, a) {
  return EDITABLE.includes(a.status) && (isStaff(user) || a.assignedToId === user.id);
}

async function evidenceFor(assessmentId) {
  const links = await prisma.evidenceLink.findMany({
    where: { entityType: 'lqor_response', entityId: { startsWith: `${assessmentId}:` } },
    include: { file: { select: { id: true, fileName: true, fileType: true, fileSize: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const byItem = {};
  for (const l of links) {
    const no = Number(l.entityId.split(':')[1]);
    (byItem[no] ||= []).push({ id: l.id, fileId: l.fileId, fileName: l.file.fileName, note: l.note });
  }
  return byItem;
}

// GET /api/assessments
router.get('/', async (req, res) => {
  const { associationId, roundId, status } = req.query;
  const where = {
    ...(associationId && { associationId }), ...(roundId && { roundId }), ...(status && { status }),
  };
  if (!isReviewer(req.user)) {
    const ids = await scopedAssociationIds(req.user);
    where.OR = [{ assignedToId: req.user.id }, { associationId: { in: ids } }];
  }
  const data = await prisma.lqorAssessment.findMany({ where, include: listInclude, orderBy: { updatedAt: 'desc' } });
  res.json({ success: true, data });
});

// GET /api/assessments/review-queue
router.get('/review-queue', async (req, res) => {
  if (!isReviewer(req.user)) fail('Only reviewers can open the review queue.', 403);
  const data = await prisma.lqorAssessment.findMany({
    where: { status: 'submitted' }, include: listInclude, orderBy: { submittedAt: 'asc' },
  });
  res.json({ success: true, data });
});

// POST /api/assessments — create for an association within a round
router.post('/', async (req, res) => {
  const { associationId, roundId, assignedToId, exceptionReason } = req.body;
  if (!isStaff(req.user) && !isFieldUser(req.user)) fail('Only facilitators, association leaders and program staff can start assessments.', 403);
  if (!associationId || !roundId) fail('Select the association and the assessment round.');
  if (!isStaff(req.user)) await assertAssociationAccess(req.user, associationId);

  const association = await prisma.association.findFirstOrThrow({
    where: { id: associationId, deletedAt: null },
    include: { registration: true, formationProfile: true, blueprints: { orderBy: { version: 'desc' }, take: 1 } },
  });
  if (!association.registration) fail('Association registration must be completed before an assessment can be created.');
  if (association.entryPathway === 'formation' && !association.leadershipEstablishedAt) {
    fail('This association is on the formation pathway. LQoR becomes available once an actual leadership structure and office holders exist (record “Leadership established” after the Founding Blueprint).');
  }

  const assignee = isStaff(req.user) ? (assignedToId || req.user.id) : req.user.id;
  if (assignee !== req.user.id) {
    const ok = await prisma.user.count({ where: { id: assignee, status: 'active', userRoles: { some: { role: { code: { in: ['facilitator', 'association_leader', 'program_manager', 'super_admin'] } } } } } });
    if (!ok) fail('Assign the assessment to an active facilitator or association leader.');
  }

  const assessment = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM assessment_rounds WHERE id = ${roundId} FOR UPDATE`;
    const round = await tx.assessmentRound.findUniqueOrThrow({ where: { id: roundId } });
    if (round.status !== 'active') fail('Assessments can only be created in an active round.');
    let participant = await tx.roundParticipant.findUnique({ where: { roundId_associationId: { roundId, associationId } } });
    if (!participant) {
      if (!isStaff(req.user)) fail('This association is not participating in the selected round. Ask the Program Manager to add it.');
      participant = await tx.roundParticipant.create({ data: { roundId, associationId } });
    }
    const previous = await tx.lqorAssessment.findFirst({ where: { associationId, roundId }, orderBy: { attempt: 'desc' } });
    const reason = typeof exceptionReason === 'string' ? exceptionReason.trim() : '';
    if (previous && (!isStaff(req.user) || !reason)) {
      fail('An assessment already exists for this association and round. Only a Program Manager can permit a second assessment, with a recorded reason.', 409);
    }
    const baseline = await tx.lqorAssessment.findFirst({
      where: { associationId, status: 'approved' }, orderBy: { approvedAt: 'desc' }, include: { positions: true },
    });
    const fp = association.formationProfile;
    const created = await tx.lqorAssessment.create({
      data: {
        associationId, roundId, attempt: (previous?.attempt ?? 0) + 1,
        exceptionReason: previous ? reason : null, exceptionById: previous ? req.user.id : null,
        assignedToId: assignee, createdById: req.user.id,
        blueprintId: association.entryPathway === 'formation' ? association.blueprints[0]?.id ?? null : null,
        baselineAssessmentId: baseline?.id ?? null,
        associationName: association.name,
        associationType: association.associationType ?? fp?.associationType ?? null,
        youthAgeMin: fp?.youthAgeMin ?? YOUTH_MIN_AGE, youthAgeMax: fp?.youthAgeMax ?? YOUTH_MAX_AGE,
        // Reassessment starts from the previous register; office holders must be confirmed.
        positions: baseline ? { create: baseline.positions.map(({ id, assessmentId, ...p }) => p) } : undefined,
      },
    });
    await audit(tx, req.user.id, 'create', 'lqor_assessment', created.id, null, { roundId, associationId, assignee, exceptionReason: reason || null, baselineAssessmentId: baseline?.id });
    await notify(tx, [assignee !== req.user.id && assignee], {
      title: 'LQoR assessment assigned', message: `You have been assigned the ${round.title} assessment for ${association.name}.`,
      type: 'assessment_assigned', relatedModel: 'LqorAssessment', relatedId: created.id,
    });
    return created;
  });
  res.status(201).json({ success: true, data: assessment });
});

// GET /api/assessments/:id — full record (form, review and scorecard all read this)
router.get('/:id', async (req, res) => {
  const a = await load(req.params.id);
  await assertView(req.user, a);
  const [evidence, submissions, reviews, result, diagnoses, blueprint, users] = await Promise.all([
    evidenceFor(a.id),
    prisma.assessmentSubmission.findMany({ where: { assessmentId: a.id }, orderBy: { version: 'desc' }, select: { id: true, version: true, submittedAt: true, submittedById: true, completeness: true, warnings: true } }),
    prisma.assessmentReview.findMany({ where: { assessmentId: a.id }, orderBy: { createdAt: 'desc' }, include: { reviewer: userName } }),
    prisma.lqorResult.findUnique({ where: { assessmentId: a.id } }),
    prisma.diagnosis.findMany({ where: { assessmentId: a.id }, include: { recommendations: true, actionPlans: { select: { id: true, title: true, status: true } } }, orderBy: { createdAt: 'asc' } }),
    a.blueprintId ? prisma.foundingBlueprint.findUnique({ where: { id: a.blueprintId }, select: { id: true, version: true, approvedAt: true } }) : null,
    prisma.user.findMany({ where: { id: { in: [a.submittedById, a.approvedById, a.createdById, a.exceptionById].filter(Boolean) } }, select: { id: true, firstName: true, lastName: true } }),
  ]);
  const validation = validateAssessment(a, a.positions, a.responses);
  res.json({
    success: true,
    data: {
      ...a, evidence, submissions, reviews, result, diagnoses, blueprint, validation,
      people: Object.fromEntries(users.map(u => [u.id, `${u.firstName} ${u.lastName}`])),
      permissions: { edit: canEdit(req.user, a), review: isReviewer(req.user) && a.status === 'submitted', staff: isStaff(req.user) },
    },
  });
});

// PUT /api/assessments/:id — save draft (Table 1, Table 2, Tables 4A–4E)
router.put('/:id', async (req, res) => {
  const a = await load(req.params.id);
  if (!canEdit(req.user, a)) fail(a.status === 'submitted' ? 'Submitted assessments are locked. A reviewer must return the assessment to the assignee before it can be edited.' : 'Only the assignee can edit a draft or flagged assessment.', 403);
  const b = req.body;
  const data = {};
  for (const k of T1_INT) {
    if (b[k] === undefined) continue;
    if (b[k] === null || b[k] === '') { data[k] = null; continue; }
    const v = Number(b[k]);
    if (!Number.isInteger(v) || v < 0) fail('Counts and ages must be whole numbers of zero or more.');
    data[k] = v;
  }
  for (const k of T1_TEXT) if (b[k] !== undefined) data[k] = typeof b[k] === 'string' ? b[k].trim() || null : null;

  let positions;
  if (b.positions !== undefined) {
    if (!Array.isArray(b.positions) || b.positions.length > 200) fail('Invalid leadership position register.');
    positions = b.positions.map((p, i) => ({
      sortOrder: i, title: String(p.title ?? '').trim(), holderName: p.holderName ? String(p.holderName).trim() : null,
      sex: ['female', 'male'].includes(p.sex) ? p.sex : null,
      age: p.age === '' || p.age == null ? null : (Number.isInteger(Number(p.age)) ? Number(p.age) : fail('Ages must be whole numbers.')),
      isPwd: !!p.isPwd, keyDecisionRole: [1, 2, 3, 4].includes(Number(p.keyDecisionRole)) ? Number(p.keyDecisionRole) : 0,
    }));
  }
  let responses;
  if (b.responses !== undefined) {
    if (!Array.isArray(b.responses)) fail('Invalid LQoR responses.');
    responses = b.responses.filter(r => ITEMS.some(i => i.no === Number(r.indicatorNo))).map(r => ({
      indicatorNo: Number(r.indicatorNo),
      score: r.score == null || r.score === '' ? null : ([1, 2, 3, 4, 5].includes(Number(r.score)) ? Number(r.score) : fail('Each LQoR score must be 1–5.')),
      observation: typeof r.observation === 'string' ? r.observation.trim() || null : null,
    }));
  }

  const saved = await prisma.$transaction(async tx => {
    if (positions) {
      await tx.leadershipPosition.deleteMany({ where: { assessmentId: a.id } });
      if (positions.length) await tx.leadershipPosition.createMany({ data: positions.map(p => ({ ...p, assessmentId: a.id })) });
    }
    if (responses) {
      for (const r of responses) {
        await tx.lqorResponse.upsert({
          where: { assessmentId_indicatorNo: { assessmentId: a.id, indicatorNo: r.indicatorNo } },
          update: { score: r.score, observation: r.observation, enteredById: req.user.id },
          create: { ...r, assessmentId: a.id, enteredById: req.user.id },
        });
      }
    }
    const merged = { ...a, ...data };
    const pos = positions ?? a.positions;
    const resp = responses ? [...a.responses.filter(x => !responses.some(r => r.indicatorNo === x.indicatorNo)), ...responses] : a.responses;
    const { completeness } = validateAssessment(merged, pos, resp);
    return tx.lqorAssessment.update({ where: { id: a.id }, data: { ...data, completeness } });
  });
  const fresh = await load(a.id);
  res.json({ success: true, data: { completeness: saved.completeness, updatedAt: fresh.updatedAt, validation: validateAssessment(fresh, fresh.positions, fresh.responses) } });
});

// POST /api/assessments/:id/submit
router.post('/:id/submit', async (req, res) => {
  const a = await load(req.params.id);
  if (!canEdit(req.user, a)) fail('Only the assignee can submit a draft or flagged assessment.', 403);
  const validation = validateAssessment(a, a.positions, a.responses);
  if (validation.errors.length) return res.status(400).json({ success: false, message: 'Correct the following before submission.', errors: validation.errors });
  const evidence = await evidenceFor(a.id);
  const now = new Date();
  await prisma.$transaction(async tx => {
    const { count } = await tx.lqorAssessment.updateMany({
      where: { id: a.id, status: { in: EDITABLE } },
      data: { status: 'submitted', submittedAt: now, submittedById: req.user.id, completeness: validation.completeness },
    });
    if (!count) fail('This assessment changed. Reload before submitting.', 409);
    const { association, round, assignedTo, result, ...record } = a;
    await tx.assessmentSubmission.create({
      data: {
        assessmentId: a.id, version: a.version, submittedById: req.user.id, submittedAt: now, completeness: validation.completeness,
        warnings: validation.warnings, snapshot: { ...record, evidence },
      },
    });
    await audit(tx, req.user.id, 'submit', 'lqor_assessment', a.id, { status: a.status }, { status: 'submitted', version: a.version });
    await notify(tx, await usersWithRoles(['reviewer', 'program_manager']), {
      title: 'Assessment submitted for review', message: `${a.association.name} — ${a.round.title} (version ${a.version}) awaits review.`,
      type: 'assessment_submitted', relatedModel: 'LqorAssessment', relatedId: a.id,
    });
  });
  res.json({ success: true, data: { status: 'submitted', version: a.version } });
});

// POST /api/assessments/:id/approve — locks the version, scores, diagnoses
router.post('/:id/approve', async (req, res) => {
  if (!isReviewer(req.user)) fail('Only reviewers and program managers can approve assessments.', 403);
  const a = await load(req.params.id);
  if (a.status !== 'submitted') fail('Only submitted assessments can be approved.', 409);
  const validation = validateAssessment(a, a.positions, a.responses);
  if (validation.errors.length) fail(`This assessment fails validation and should be flagged: ${validation.errors[0]}`);
  const result = computeResult(a, a.positions, a.responses);
  const evidenceByItem = await evidenceFor(a.id);
  const comments = typeof req.body.comments === 'string' ? req.body.comments.trim() : null;
  const diagnoses = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM assessment_rounds WHERE id = ${a.roundId} FOR UPDATE`;
    const { count } = await tx.lqorAssessment.updateMany({
      where: { id: a.id, status: 'submitted' }, data: { status: 'approved', approvedAt: new Date(), approvedById: req.user.id },
    });
    if (!count) fail('This assessment changed. Reload before approving.', 409);
    await tx.assessmentReview.create({ data: { assessmentId: a.id, version: a.version, reviewerId: req.user.id, decision: 'approved', comments } });
    const s = result.structural;
    await tx.lqorResult.create({
      data: {
        assessmentId: a.id, associationId: a.associationId, roundId: a.roundId, instrumentVersion: result.instrumentVersion, version: a.version,
        itemScores: result.score.itemScores,
        ...Object.fromEntries(result.score.domainScores.map(d => [`domain${d.code}`, d.score])),
        domainScores: result.score.domainScores, totalScore: result.score.total, band: result.score.band, rbetStage: result.score.stage,
        womenPct: s.women.representation.percent, youthPct: s.youth.representation.percent,
        adultWomenPct: s.adultWomen.representation.percent, pwdPct: s.pwd.representation.percent,
        structural: s, structuralCategory: result.structuralCategory, combinedInterpretation: result.combined,
        table9: result.table9, inclusionProfile: result.profile, scorecard: result.scorecard,
        lacksMeaningfulInfluence: result.lacksInfluence, mainImprovementArea: result.mainImprovementArea,
        primaryPriority: result.profile.primaryPriority,
      },
    });
    const created = await runDiagnosis(tx, { assessment: a, responses: a.responses, result, evidenceByItem, userId: req.user.id });
    // The approved LQoR informs the shared Canvas (refinement mode for formed associations).
    const canvas = await tx.canvasPlan.findUnique({ where: { associationId: a.associationId } });
    if (canvas) await tx.canvasPlan.update({ where: { id: canvas.id }, data: { mode: 'existing', sourceAssessmentId: a.id } });
    await audit(tx, req.user.id, 'approve', 'lqor_assessment', a.id, { status: 'submitted' }, { status: 'approved', version: a.version, totalScore: result.score.total, diagnoses: created.length });
    const members = await tx.associationMember.findMany({ where: { associationId: a.associationId }, select: { userId: true } });
    await notify(tx, [a.assignedToId, ...members.map(m => m.userId)], {
      title: 'Assessment approved', message: `${a.association.name} — ${a.round.title}: LQoR ${result.score.total}/100 (${result.score.band} · ${result.score.stage}). ${created.length} Canvas diagnoses generated.`,
      type: 'assessment_approved', relatedModel: 'LqorAssessment', relatedId: a.id,
    });
    return created;
  });
  res.json({ success: true, data: { status: 'approved', totalScore: result.score.total, diagnoses: diagnoses.length } });
});

// POST /api/assessments/:id/flag — return to assignee with reviewer comments
router.post('/:id/flag', async (req, res) => {
  if (!isReviewer(req.user)) fail('Only reviewers and program managers can flag assessments.', 403);
  const comments = typeof req.body.comments === 'string' ? req.body.comments.trim() : '';
  if (!comments) fail('Enter reviewer comments explaining what the assignee must correct.');
  const a = await load(req.params.id);
  if (a.status !== 'submitted') fail('Only submitted assessments can be flagged.', 409);
  await prisma.$transaction(async tx => {
    const { count } = await tx.lqorAssessment.updateMany({ where: { id: a.id, status: 'submitted' }, data: { status: 'flagged', version: a.version + 1 } });
    if (!count) fail('This assessment changed. Reload before flagging.', 409);
    await tx.assessmentReview.create({ data: { assessmentId: a.id, version: a.version, reviewerId: req.user.id, decision: 'flagged', comments } });
    await audit(tx, req.user.id, 'flag', 'lqor_assessment', a.id, { status: 'submitted', version: a.version }, { status: 'flagged', version: a.version + 1, comments });
    await notify(tx, [a.assignedToId], {
      title: 'Assessment returned for correction', message: `${a.association.name} — ${a.round.title}: ${comments}`,
      type: 'assessment_flagged', relatedModel: 'LqorAssessment', relatedId: a.id,
    });
  });
  res.json({ success: true, data: { status: 'flagged' } });
});

// PUT /api/assessments/:id/assign — program staff reassign before approval
router.put('/:id/assign', async (req, res) => {
  if (!isStaff(req.user)) fail('Only program staff can reassign assessments.', 403);
  const a = await prisma.lqorAssessment.findUniqueOrThrow({ where: { id: req.params.id } });
  if (a.status === 'approved') fail('Approved assessments are locked.', 409);
  const updated = await prisma.lqorAssessment.update({ where: { id: a.id }, data: { assignedToId: req.body.assignedToId } });
  await audit(null, req.user.id, 'reassign', 'lqor_assessment', a.id, { assignedToId: a.assignedToId }, { assignedToId: req.body.assignedToId });
  res.json({ success: true, data: updated });
});

// PUT /api/assessments/:id/agreed-actions — Table 9 "Suggested/Agreed action(s)".
// Stored on the result as an interpretation; the underlying assessment is never changed.
router.put('/:id/agreed-actions', async (req, res) => {
  const a = await prisma.lqorAssessment.findUniqueOrThrow({ where: { id: req.params.id } });
  if (!isStaff(req.user)) { if (!isFieldUser(req.user)) fail('Access denied.', 403); await assertAssociationAccess(req.user, a.associationId); }
  const result = await prisma.lqorResult.update({ where: { assessmentId: a.id }, data: { agreedActions: String(req.body.agreedActions ?? '').trim() || null } });
  await audit(null, req.user.id, 'update', 'lqor_result.agreed_actions', result.id, null, { agreedActions: result.agreedActions });
  res.json({ success: true, data: result });
});

// GET /api/assessments/:id/submissions/:version — immutable submitted snapshot
router.get('/:id/submissions/:version', async (req, res) => {
  const a = await prisma.lqorAssessment.findUniqueOrThrow({ where: { id: req.params.id } });
  await assertView(req.user, a);
  const s = await prisma.assessmentSubmission.findUniqueOrThrow({ where: { assessmentId_version: { assessmentId: a.id, version: Number(req.params.version) } } });
  res.json({ success: true, data: s });
});

export default router;
