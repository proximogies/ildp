import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { isStaff, isReviewer, fail, assertAssociationAccess, assertCanEditAssociation, audit, scopedAssociationIds } from '../ilm/access.js';
import { activeRules } from '../ilm/runDiagnosis.js';
import { METRICS, evaluateRule } from '../ilm/diagnosis.js';
import { computeResult } from '../ilm/scoring.js';
import { MODULES } from '../ilm/instrument.js';

// ─── Diagnoses ───────────────────────────────────────────────────────────────
export const diagnosisRouter = Router();
diagnosisRouter.use(authenticate);

diagnosisRouter.get('/', async (req, res) => {
  const { associationId, assessmentId, status } = req.query;
  const where = { ...(associationId && { associationId }), ...(assessmentId && { assessmentId }), ...(status && { status }) };
  if (associationId) await assertAssociationAccess(req.user, associationId);
  else if (!isReviewer(req.user)) where.associationId = { in: await scopedAssociationIds(req.user) };
  const data = await prisma.diagnosis.findMany({
    where, include: { recommendations: true, association: { select: { id: true, name: true } }, assessment: { select: { id: true, round: { select: { title: true } } } }, actionPlans: { select: { id: true, title: true, status: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data });
});

// Manual finding recorded by a facilitator (e.g. "No gender or youth provisions in constitution").
diagnosisRouter.post('/', async (req, res) => {
  const { assessmentId, ruleCode, finding, canvasModules, observation } = req.body;
  const assessment = await prisma.lqorAssessment.findFirstOrThrow({ where: { id: assessmentId, status: 'approved' } });
  await assertCanEditAssociation(req.user, assessment.associationId);
  const note = typeof observation === 'string' ? observation.trim() : '';
  if (!note) fail('Enter the supporting observation or evidence for this finding.');
  let rule = null;
  if (ruleCode) rule = (await activeRules(prisma)).find(r => r.code === ruleCode && r.triggerType === 'manual') ?? fail('Unknown manual finding rule.');
  const modules = rule ? rule.canvasModules : (Array.isArray(canvasModules) ? canvasModules.map(Number).filter(n => MODULES.some(m => m.no === n)) : []);
  const text = rule ? rule.finding : (typeof finding === 'string' ? finding.trim() : '');
  if (!text || !modules.length) fail('Enter the finding and at least one Canvas module.');
  const d = await prisma.diagnosis.create({
    data: {
      associationId: assessment.associationId, assessmentId: assessment.id, roundId: assessment.roundId,
      ruleId: rule?.id, ruleCode: rule?.code ?? 'MANUAL', ruleVersion: rule?.version ?? 1, source: 'manual',
      sourceIndicator: 'Facilitated observation', finding: text, canvasModules: modules, evidence: { observation: note }, createdById: req.user.id,
      recommendations: { create: (rule?.recommendations ?? []).map(t => ({ text: t, ruleVersion: rule.version })) },
    },
    include: { recommendations: true },
  });
  await audit(null, req.user.id, 'create', 'diagnosis', d.id, null, { finding: text, modules });
  res.status(201).json({ success: true, data: d });
});

diagnosisRouter.put('/:id', async (req, res) => {
  const d = await prisma.diagnosis.findUniqueOrThrow({ where: { id: req.params.id } });
  await assertCanEditAssociation(req.user, d.associationId);
  if (!['open', 'addressed', 'dismissed'].includes(req.body.status)) fail('Select a valid diagnosis status.');
  const updated = await prisma.diagnosis.update({ where: { id: d.id }, data: { status: req.body.status, statusNote: req.body.statusNote?.trim() || null } });
  await audit(null, req.user.id, 'update', 'diagnosis', d.id, { status: d.status }, { status: updated.status, note: updated.statusNote });
  res.json({ success: true, data: updated });
});

// Accept / amend / reject a recommendation (stored with rule version).
diagnosisRouter.put('/recommendations/:id', async (req, res) => {
  const rec = await prisma.diagnosisRecommendation.findUniqueOrThrow({ where: { id: req.params.id }, include: { diagnosis: true } });
  await assertCanEditAssociation(req.user, rec.diagnosis.associationId);
  const { decision } = req.body;
  if (!['accepted', 'amended', 'rejected', 'pending'].includes(decision)) fail('Choose accept, amend or reject.');
  const amendedText = typeof req.body.amendedText === 'string' ? req.body.amendedText.trim() : '';
  if (decision === 'amended' && !amendedText) fail('Enter the amended recommendation.');
  const updated = await prisma.diagnosisRecommendation.update({
    where: { id: rec.id },
    data: { decision, amendedText: decision === 'amended' ? amendedText : null, decisionNote: req.body.note?.trim() || null, decidedById: req.user.id, decidedAt: new Date() },
  });
  await audit(null, req.user.id, 'decide', 'diagnosis_recommendation', rec.id, { decision: rec.decision }, { decision, amendedText });
  res.json({ success: true, data: updated });
});

// ─── Configurable rules ──────────────────────────────────────────────────────
export const rulesRouter = Router();
rulesRouter.use(authenticate);

rulesRouter.get('/', async (req, res) => {
  const all = await prisma.diagnosisRule.findMany({ orderBy: [{ code: 'asc' }, { version: 'desc' }] });
  const active = await activeRules(prisma);
  res.json({ success: true, data: { active, history: all, metrics: METRICS } });
});

// POST /api/diagnosis-rules/:code/preview — which latest approved assessments would trigger
// the rule as currently active and as proposed. Nothing is saved.
rulesRouter.post('/:code/preview', async (req, res) => {
  if (!isStaff(req.user)) fail('Only program staff can preview diagnosis rules.', 403);
  const current = (await activeRules(prisma)).find(r => r.code === req.params.code)
    ?? await prisma.diagnosisRule.findFirst({ where: { code: req.params.code }, orderBy: { version: 'desc' } });
  if (!current) fail('Rule not found.', 404);
  if (current.triggerType === 'manual') return res.json({ success: true, data: { manual: true, assessments: [] } });
  const config = req.body.config ?? current.config;
  if (!['lt', 'lte', 'gt', 'gte', 'eq', 'is_true'].includes(config.op)) fail('Invalid rule operator.');
  const proposed = { ...current, config };
  const approved = await prisma.lqorAssessment.findMany({
    where: { status: 'approved', association: { deletedAt: null } },
    include: { positions: true, responses: true, association: { select: { id: true, name: true } }, round: { select: { title: true } } },
    orderBy: { approvedAt: 'desc' },
  });
  const latest = new Map();
  for (const a of approved) if (!latest.has(a.associationId)) latest.set(a.associationId, a);
  const assessments = [...latest.values()].map(a => {
    const result = computeResult(a, a.positions, a.responses);
    const ctx = { result, responses: a.responses, evidenceByItem: {} };
    const before = evaluateRule(current, ctx);
    const after = evaluateRule(proposed, ctx);
    return { assessmentId: a.id, association: a.association.name, round: a.round.title, current: !!before, proposed: !!after, source: (after || before)?.sourceIndicator ?? null };
  });
  res.json({
    success: true,
    data: {
      assessments, total: assessments.length,
      currentCount: assessments.filter(x => x.current).length, proposedCount: assessments.filter(x => x.proposed).length,
    },
  });
});

// Editing a rule creates a new version; previous versions stay for traceability.
rulesRouter.put('/:code', async (req, res) => {
  if (!isStaff(req.user)) fail('Only program staff can change diagnosis rules.', 403);
  const current = (await activeRules(prisma)).find(r => r.code === req.params.code);
  const latest = await prisma.diagnosisRule.findFirst({ where: { code: req.params.code }, orderBy: { version: 'desc' } });
  if (!latest) fail('Rule not found.', 404);
  const base = current ?? latest;
  const b = req.body;
  const modules = (b.canvasModules ?? base.canvasModules).map(Number);
  if (!modules.length || modules.some(n => !MODULES.some(m => m.no === n))) fail('Select at least one valid Canvas module.');
  const recs = (b.recommendations ?? base.recommendations).map(s => String(s).trim()).filter(Boolean);
  const config = b.config ?? base.config;
  if (b.config && base.triggerType !== 'manual' && !['lt', 'lte', 'gt', 'gte', 'eq', 'is_true'].includes(config.op)) fail('Invalid rule operator.');
  const rule = await prisma.$transaction(async tx => {
    await tx.diagnosisRule.updateMany({ where: { code: base.code }, data: { isActive: false } });
    return tx.diagnosisRule.create({
      data: {
        code: base.code, version: latest.version + 1, name: b.name?.trim() || base.name, triggerType: base.triggerType,
        config, finding: b.finding?.trim() || base.finding, canvasModules: modules, recommendations: recs,
        isActive: b.isActive ?? true, createdById: req.user.id,
      },
    });
  });
  await audit(null, req.user.id, 'version', 'diagnosis_rule', rule.id, { version: base.version }, { version: rule.version });
  res.json({ success: true, data: rule });
});
