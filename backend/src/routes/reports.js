// Reports (Program Manager): generated from the same records the dashboard uses. Round
// reports aggregate associations without changing their source records.
import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { isStaff, isReviewer, fail, assertAssociationAccess, userName } from '../ilm/access.js';
import { MODULES, DOMAINS } from '../ilm/instrument.js';

const router = Router();
router.use(authenticate);

const logReport = (req, reportType, data) => prisma.report.create({ data: { reportType, generatedById: req.user.id, ...data } });

// GET /api/reports — generation log
router.get('/', async (req, res) => {
  if (!isReviewer(req.user)) fail('Access denied.', 403);
  const reports = await prisma.report.findMany({
    include: { generatedBy: userName, association: { select: { id: true, name: true } } }, orderBy: { generatedAt: 'desc' }, take: 50,
  });
  res.json({ success: true, data: reports });
});

// GET /api/reports/association/:id?assessmentId=
router.get('/association/:id', async (req, res) => {
  await assertAssociationAccess(req.user, req.params.id);
  const association = await prisma.association.findUniqueOrThrow({
    where: { id: req.params.id },
    include: { registration: true, formationProfile: true, blueprints: { orderBy: { version: 'desc' } } },
  });
  const approved = await prisma.lqorAssessment.findMany({
    where: { associationId: association.id, status: 'approved' },
    include: { result: true, round: true, positions: { orderBy: { sortOrder: 'asc' } }, responses: { orderBy: { indicatorNo: 'asc' } }, reviews: { include: { reviewer: userName } } },
    orderBy: { approvedAt: 'asc' },
  });
  const assessment = req.query.assessmentId ? approved.find(a => a.id === req.query.assessmentId) : approved.at(-1);
  const [diagnoses, actions, canvas] = await Promise.all([
    prisma.diagnosis.findMany({ where: { associationId: association.id, ...(assessment && { assessmentId: assessment.id }) }, include: { recommendations: true } }),
    prisma.actionPlan.findMany({ where: { associationId: association.id, kind: { in: ['founding', 'improvement'] } }, include: { assignedTo: userName, updates: { orderBy: { updatedAt: 'desc' }, take: 1 } }, orderBy: { dueDate: 'asc' } }),
    prisma.canvasPlan.findUnique({ where: { associationId: association.id }, include: { modules: { orderBy: { moduleNo: 'asc' } } } }),
  ]);
  const priorityCount = {};
  for (const d of diagnoses.filter(x => x.status !== 'dismissed')) for (const m of d.canvasModules) priorityCount[m] = (priorityCount[m] || 0) + 1;
  const canvasPriorities = Object.entries(priorityCount).sort((a, b) => b[1] - a[1]).map(([no, count]) => {
    const entry = canvas?.modules.find(m => m.moduleNo === Number(no));
    return { no: Number(no), title: MODULES.find(m => m.no === Number(no)).title, diagnoses: count, selectedIntervention: entry?.selectedIntervention ?? null, desiredState: entry?.desiredState ?? null };
  });
  const comparison = approved.map(a => ({
    assessmentId: a.id, round: a.round.title, roundType: a.round.roundType, totalScore: a.result?.totalScore, stage: a.result?.rbetStage,
    womenPct: a.result?.womenPct, youthPct: a.result?.youthPct, domains: Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map(c => [c, a.result?.[`domain${c}`]])),
  }));
  await logReport(req, 'association', { associationId: association.id, assessmentId: null, parametersJson: { lqorAssessmentId: assessment?.id ?? null } });
  res.json({ success: true, data: { association, assessment, diagnoses, actions, canvas, canvasPriorities, comparison, generatedAt: new Date() } });
});

// GET /api/reports/round/:id?format=csv
router.get('/round/:id', async (req, res) => {
  if (!isStaff(req.user)) fail('Round reports are available to program staff.', 403);
  const round = await prisma.assessmentRound.findUniqueOrThrow({
    where: { id: req.params.id },
    include: {
      participants: { include: { association: { select: { id: true, name: true, state: true, entryPathway: true } }, facilitator: userName } },
      lqorAssessments: { include: { result: true, association: { select: { id: true, name: true } } } },
    },
  });
  // Latest attempt per association (exceptions keep history but the latest attempt reports).
  const latest = new Map();
  for (const a of round.lqorAssessments) if (!latest.has(a.associationId) || latest.get(a.associationId).attempt < a.attempt) latest.set(a.associationId, a);
  const rows = round.participants.map(p => {
    const a = latest.get(p.associationId);
    const r = a?.status === 'approved' ? a.result : null;
    return {
      associationId: p.associationId, association: p.association.name, state: p.association.state, pathway: p.association.entryPathway,
      facilitator: p.facilitator ? `${p.facilitator.firstName} ${p.facilitator.lastName}` : null, deadline: p.deadline,
      assessmentId: a?.id ?? null, status: a?.status ?? 'not_started', attempt: a?.attempt ?? null,
      totalScore: r?.totalScore ?? null, band: r?.band ?? null, stage: r?.rbetStage ?? null,
      womenPct: r?.womenPct ?? null, youthPct: r?.youthPct ?? null, adultWomenPct: r?.adultWomenPct ?? null,
      structuralCategory: r?.structuralCategory ?? null, lacksInfluence: r?.lacksMeaningfulInfluence ?? null,
      ...Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map(c => [`domain${c}`, r?.[`domain${c}`] ?? null])),
    };
  });
  const scored = rows.filter(r => r.totalScore != null);
  const avg = k => (scored.length ? Math.round((scored.reduce((s, r) => s + (r[k] ?? 0), 0) / scored.length) * 10) / 10 : null);
  const summary = {
    participants: rows.length, approved: scored.length,
    statusCounts: Object.fromEntries(['not_started', 'draft', 'submitted', 'flagged', 'approved'].map(s => [s, rows.filter(r => r.status === s).length])),
    averageScore: avg('totalScore'), averageWomenPct: avg('womenPct'), averageYouthPct: avg('youthPct'),
    stageDistribution: Object.fromEntries(['Reach', 'Benefit', 'Empower', 'Transform'].map(s => [s, scored.filter(r => r.stage === s).length])),
    domainAverages: DOMAINS.map(d => ({ code: d.code, title: d.title, average: avg(`domain${d.code}`), maximum: d.items.length * 5 })),
  };
  await logReport(req, 'round', { parametersJson: { roundId: round.id, format: req.query.format || 'json' } });
  if (req.query.format === 'csv') {
    const cols = ['association', 'state', 'pathway', 'facilitator', 'status', 'attempt', 'totalScore', 'band', 'stage', 'womenPct', 'youthPct', 'adultWomenPct', 'domainA', 'domainB', 'domainC', 'domainD', 'domainE', 'structuralCategory', 'lacksInfluence', 'assessmentId'];
    const esc = v => (v == null ? '' : `"${String(v).replace(/"/g, '""')}"`);
    const csv = [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="round-${round.title.replace(/[^\w-]+/g, '_')}.csv"`);
    return res.send(csv);
  }
  res.json({ success: true, data: { round: { id: round.id, title: round.title, period: round.period, roundType: round.roundType, startDate: round.startDate, endDate: round.endDate, status: round.status }, rows, summary } });
});

export default router;
