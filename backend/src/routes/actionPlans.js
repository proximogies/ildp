// Inclusive Leadership Action Plan (IMPROVE layer). Every action remains linked to its
// originating LQoR indicator / diagnosis, Canvas module and round — or, for formation, to the
// Founding Blueprint. Changes are timestamped as monitoring updates; completed actions keep
// their evidence and approval history.
import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { isStaff, isReviewer, fail, scopedAssociationIds, assertAssociationAccess, assertCanEditAssociation, audit, notify, userName } from '../ilm/access.js';
import { MODULES } from '../ilm/instrument.js';

const router = Router();
router.use(authenticate);

const STATUSES = ['not_started', 'in_progress', 'blocked', 'completed'];
const date = v => (v ? new Date(v) : null);
const str = v => (typeof v === 'string' ? v.trim() || null : null);

const include = {
  association: { select: { id: true, name: true, entryPathway: true } },
  assignedTo: userName,
  diagnosis: { select: { id: true, finding: true, sourceIndicator: true, ruleCode: true, ruleVersion: true } },
  lqorAssessment: { select: { id: true, round: { select: { id: true, title: true } } } },
  blueprint: { select: { id: true, version: true } },
  updates: { include: { updatedBy: userName }, orderBy: { updatedAt: 'desc' } },
};

const withOverdue = p => ({ ...p, overdue: !!(p.dueDate && p.status !== 'completed' && new Date(p.dueDate) < new Date()) });

// GET /api/action-plans
router.get('/', async (req, res) => {
  const { associationId, kind, status, assessmentId, roundId, module } = req.query;
  const where = {
    kind: kind ? kind : { in: ['founding', 'improvement'] },
    ...(associationId && { associationId }), ...(status && { status }), ...(assessmentId && { lqorAssessmentId: assessmentId }),
    ...(roundId && { roundId }), ...(module && { canvasModuleNo: Number(module) }),
  };
  if (associationId) await assertAssociationAccess(req.user, associationId);
  else if (!isReviewer(req.user)) where.associationId = { in: await scopedAssociationIds(req.user) };
  const plans = await prisma.actionPlan.findMany({ where, include, orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }] });
  res.json({ success: true, data: plans.map(withOverdue) });
});

// POST /api/action-plans — generated from a selected Canvas intervention (or added to the
// Founding Action Plan for a formation association).
router.post('/', async (req, res) => {
  const b = req.body;
  await assertCanEditAssociation(req.user, b.associationId);
  const kind = b.kind === 'founding' ? 'founding' : 'improvement';
  const moduleNo = Number(b.canvasModuleNo);
  if (!MODULES.some(m => m.no === moduleNo)) fail('Select the Canvas module this action comes from.');
  const canvas = await prisma.canvasPlan.findUnique({ where: { associationId: b.associationId }, include: { modules: { where: { moduleNo } } } });
  const entry = canvas?.modules[0];
  const title = str(b.title) || entry?.selectedIntervention || entry?.agreedDesign;
  if (!title) fail('Record the selected intervention in the Canvas module first.');
  const required = { gap: str(b.gap), responsiblePerson: str(b.responsiblePerson), indicatorText: str(b.indicatorText), baseline: str(b.baseline), target: str(b.target) };
  if (Object.values(required).some(v => !v)) fail('Complete gap, responsible person, indicator, baseline and target.');
  const startDate = date(b.startDate); const dueDate = date(b.dueDate);
  if (!startDate || !dueDate || dueDate < startDate) fail('Enter a start date and a due date on or after it.');

  let link = {};
  if (kind === 'improvement') {
    const diagnosis = await prisma.diagnosis.findFirst({ where: { id: b.diagnosisId, associationId: b.associationId } });
    if (!diagnosis) fail('Link the action to the LQoR diagnosis it addresses.');
    if (!diagnosis.canvasModules.includes(moduleNo)) fail('That diagnosis does not feed the selected Canvas module.');
    let recId = null;
    if (b.diagnosisRecommendationId) {
      const rec = await prisma.diagnosisRecommendation.findFirst({ where: { id: b.diagnosisRecommendationId, diagnosisId: diagnosis.id } });
      if (!rec || !['accepted', 'amended'].includes(rec.decision)) fail('Only accepted or amended recommendations can become actions.');
      recId = rec.id;
    }
    link = { diagnosisId: diagnosis.id, diagnosisRecommendationId: recId, lqorAssessmentId: diagnosis.assessmentId, roundId: diagnosis.roundId, sourceIndicator: diagnosis.sourceIndicator };
  } else {
    const bp = await prisma.foundingBlueprint.findFirst({ where: { associationId: b.associationId }, orderBy: { version: 'desc' } });
    if (!bp) fail('Founding actions require an approved Founding Blueprint.');
    link = { blueprintId: bp.id, sourceIndicator: `Founding Blueprint v${bp.version} · Canvas module ${moduleNo}` };
  }
  const plan = await prisma.$transaction(async tx => {
    const p = await tx.actionPlan.create({
      data: {
        associationId: b.associationId, kind, canvasModuleNo: moduleNo, ...link, title, description: str(b.description), ...required,
        assignedToId: b.assignedToId || null, startDate, dueDate, timeline: str(b.timeline), priority: ['low', 'medium', 'high', 'critical'].includes(b.priority) ? b.priority : 'medium',
        createdById: req.user.id,
      },
      include,
    });
    if (link.diagnosisId) await tx.diagnosis.update({ where: { id: link.diagnosisId }, data: { status: 'addressed' } });
    await tx.actionPlanUpdate.create({ data: { actionPlanId: p.id, updateNote: 'Action created', status: 'not_started', progressPercent: 0, updatedById: req.user.id, changes: { created: { title, ...required, startDate, dueDate } } } });
    await audit(tx, req.user.id, 'create', 'action_plan', p.id, null, { kind, moduleNo, ...link });
    await notify(tx, [p.assignedToId !== req.user.id && p.assignedToId], { title: 'Action assigned', message: `${title} (${p.association.name})`, type: 'action_assigned', relatedModel: 'ActionPlan', relatedId: p.id });
    return p;
  });
  res.status(201).json({ success: true, data: withOverdue(plan) });
});

// PUT /api/action-plans/:id — edit; every change is timestamped
router.put('/:id', async (req, res) => {
  const p = await prisma.actionPlan.findUniqueOrThrow({ where: { id: req.params.id } });
  await assertCanEditAssociation(req.user, p.associationId);
  const b = req.body;
  const data = {};
  for (const k of ['title', 'description', 'gap', 'responsiblePerson', 'timeline', 'indicatorText', 'baseline', 'target']) if (b[k] !== undefined) data[k] = str(b[k]);
  if (b.assignedToId !== undefined) data.assignedToId = b.assignedToId || null;
  if (b.startDate !== undefined) data.startDate = date(b.startDate);
  if (b.dueDate !== undefined) data.dueDate = date(b.dueDate);
  if ((data.dueDate ?? p.dueDate) && (data.startDate ?? p.startDate) && (data.dueDate ?? p.dueDate) < (data.startDate ?? p.startDate)) fail('The due date must be on or after the start date.');
  const changes = Object.fromEntries(Object.entries(data).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(p[k])).map(([k, v]) => [k, { from: p[k], to: v }]));
  if (!Object.keys(changes).length) return res.json({ success: true, data: p });
  const note = str(b.note) || `Updated ${Object.keys(changes).join(', ')}`;
  const updated = await prisma.$transaction(async tx => {
    await tx.actionPlanUpdate.create({ data: { actionPlanId: p.id, updateNote: note, status: p.status, progressPercent: p.progressPercent, updatedById: req.user.id, changes } });
    await audit(tx, req.user.id, 'update', 'action_plan', p.id, null, changes);
    return tx.actionPlan.update({ where: { id: p.id }, data, include });
  });
  res.json({ success: true, data: withOverdue(updated) });
});

// POST /api/action-plans/:id/updates — monitoring update (status, progress, evidence)
router.post('/:id/updates', async (req, res) => {
  const p = await prisma.actionPlan.findUniqueOrThrow({ where: { id: req.params.id } });
  await assertCanEditAssociation(req.user, p.associationId);
  const status = req.body.status ?? p.status;
  if (!STATUSES.includes(status)) fail('Select a valid status.');
  const progress = req.body.progressPercent === undefined || req.body.progressPercent === '' ? (status === 'completed' ? 100 : p.progressPercent) : Number(req.body.progressPercent);
  if (!Number.isInteger(progress) || progress < 0 || progress > 100) fail('Progress must be 0–100%.');
  const note = str(req.body.updateNote);
  if (!note) fail('Enter a progress update.');
  const evidence = str(req.body.evidence);
  const hasFile = req.body.evidenceFileId ? await prisma.uploadedFile.count({ where: { id: req.body.evidenceFileId } }) : 0;
  if (status === 'completed' && !evidence && !hasFile) fail('Provide evidence of implementation when completing an action.');
  const changes = {};
  if (status !== p.status) changes.status = { from: p.status, to: status };
  if (progress !== p.progressPercent) changes.progressPercent = { from: p.progressPercent, to: progress };
  const update = await prisma.$transaction(async tx => {
    const u = await tx.actionPlanUpdate.create({ data: { actionPlanId: p.id, updateNote: note, status, progressPercent: progress, evidence, updatedById: req.user.id, changes } });
    if (hasFile) await tx.evidenceLink.create({ data: { fileId: req.body.evidenceFileId, entityType: 'action_update', entityId: u.id, createdById: req.user.id } });
    await tx.actionPlan.update({
      where: { id: p.id },
      data: { status, progressPercent: progress, completedAt: status === 'completed' ? (p.completedAt ?? new Date()) : null, ...(status !== 'completed' && { approvedAt: null, approvedById: null }) },
    });
    await audit(tx, req.user.id, 'progress', 'action_plan', p.id, null, { ...changes, note });
    return u;
  });
  res.status(201).json({ success: true, data: update });
});

// POST /api/action-plans/:id/approve — Program Manager approves a completed action
router.post('/:id/approve', async (req, res) => {
  if (!isStaff(req.user)) fail('Only program staff can approve completed actions.', 403);
  const p = await prisma.actionPlan.findUniqueOrThrow({ where: { id: req.params.id } });
  if (p.status !== 'completed') fail('Only completed actions can be approved.');
  await prisma.$transaction([
    prisma.actionPlan.update({ where: { id: p.id }, data: { approvedAt: new Date(), approvedById: req.user.id } }),
    prisma.actionPlanUpdate.create({ data: { actionPlanId: p.id, updateNote: str(req.body.note) || 'Completion approved', status: 'completed', progressPercent: 100, updatedById: req.user.id, changes: { approved: true } } }),
  ]);
  await audit(null, req.user.id, 'approve', 'action_plan', p.id, null, { approved: true });
  res.json({ success: true });
});

export default router;
