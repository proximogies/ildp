// Dashboard (Monitoring): live from source records; every value carries the assessment and
// round it comes from.
import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { isReviewer, scopedAssociationIds } from '../ilm/access.js';
import { MODULES } from '../ilm/instrument.js';

const router = Router();
router.use(authenticate);

router.get('/summary', async (req, res) => {
  const { roundId } = req.query;
  const scope = isReviewer(req.user) ? null : await scopedAssociationIds(req.user);
  const assocWhere = { deletedAt: null, ...(scope && { id: { in: scope } }) };
  const lqorWhere = { ...(scope && { associationId: { in: scope } }), ...(roundId && { roundId }), association: { deletedAt: null } };

  const [associations, rounds, statusGroups, approved, actions, diagnoses, notifications, recent] = await Promise.all([
    prisma.association.findMany({
      where: assocWhere,
      select: {
        id: true, name: true, entryPathway: true, leadershipEstablishedAt: true, registration: { select: { id: true } },
        formationProfile: { select: { formationStatus: true } }, canvasPlan: { select: { approvedAt: true, mode: true } },
        _count: { select: { blueprints: true } },
      },
    }),
    prisma.assessmentRound.findMany({ where: { status: 'active' }, include: { _count: { select: { lqorAssessments: true, participants: true } } }, orderBy: { endDate: 'asc' } }),
    prisma.lqorAssessment.groupBy({ by: ['status'], where: lqorWhere, _count: true }),
    prisma.lqorAssessment.findMany({
      where: { ...lqorWhere, status: 'approved' },
      include: { result: true, association: { select: { id: true, name: true } }, round: { select: { id: true, title: true, startDate: true } } },
      orderBy: { approvedAt: 'desc' },
    }),
    prisma.actionPlan.findMany({ where: { kind: { in: ['founding', 'improvement'] }, ...(scope && { associationId: { in: scope } }) }, select: { id: true, status: true, dueDate: true, kind: true, associationId: true } }),
    prisma.diagnosis.findMany({ where: { status: { not: 'dismissed' }, ...(scope && { associationId: { in: scope } }) }, select: { associationId: true, assessmentId: true, canvasModules: true, status: true } }),
    prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 6 }),
    prisma.lqorAssessment.findMany({ where: lqorWhere, take: 8, orderBy: { updatedAt: 'desc' }, include: { association: { select: { id: true, name: true } }, round: { select: { id: true, title: true } }, result: { select: { totalScore: true, rbetStage: true } } } }),
  ]);

  // Latest approved assessment per association (for the selected round, if any).
  const latest = new Map();
  for (const a of approved) if (!latest.has(a.associationId)) latest.set(a.associationId, a);
  const results = [...latest.values()].filter(a => a.result);

  const statusCounts = Object.fromEntries(['draft', 'submitted', 'flagged', 'approved'].map(s => [s, statusGroups.find(g => g.status === s)?._count ?? 0]));
  const now = new Date();
  const actionCounts = {
    total: actions.length,
    not_started: actions.filter(a => a.status === 'not_started').length,
    in_progress: actions.filter(a => a.status === 'in_progress').length,
    blocked: actions.filter(a => a.status === 'blocked').length,
    completed: actions.filter(a => a.status === 'completed').length,
    overdue: actions.filter(a => a.status !== 'completed' && a.dueDate && new Date(a.dueDate) < now).length,
  };

  const stageDistribution = ['Reach', 'Benefit', 'Empower', 'Transform'].map(stage => ({ stage, count: results.filter(a => a.result.rbetStage === stage).length }));
  const domainAverages = ['A', 'B', 'C', 'D', 'E'].map(code => {
    const vals = results.map(a => a.result[`domain${code}`]);
    const max = code === 'A' ? 25 : code === 'C' ? 15 : 20;
    const avg = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
    return { code, average: avg == null ? null : Math.round(avg * 10) / 10, maximum: max, percent: avg == null ? null : Math.round((avg / max) * 100) };
  });

  const formation = associations.filter(a => a.entryPathway === 'formation');
  const formationStages = {
    profile: formation.filter(a => !a.formationProfile).length,
    designing: formation.filter(a => a.formationProfile && !a._count.blueprints).length,
    blueprint: formation.filter(a => a._count.blueprints && !a.leadershipEstablishedAt).length,
    established: formation.filter(a => a.leadershipEstablishedAt && !latest.has(a.id)).length,
    baseline: formation.filter(a => latest.has(a.id)).length,
  };

  // Association Inclusive Leadership Profile (STEP 8 scorecard)
  const profiles = results.map(a => {
    const modules = {};
    for (const d of diagnoses.filter(x => x.assessmentId === a.id && x.status === 'open')) for (const m of d.canvasModules) modules[m] = (modules[m] || 0) + 1;
    const priorities = Object.entries(modules).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([no, count]) => ({ no: Number(no), title: MODULES.find(m => m.no === Number(no))?.title, count }));
    const acts = actions.filter(x => x.associationId === a.associationId && x.kind === 'improvement');
    return {
      association: a.association, assessmentId: a.id, round: a.round, totalScore: a.result.totalScore, band: a.result.band, stage: a.result.rbetStage,
      scorecard: a.result.scorecard, priorities, primaryPriority: a.result.primaryPriority,
      actions: { total: acts.length, completed: acts.filter(x => x.status === 'completed').length },
    };
  });

  res.json({
    success: true,
    data: {
      totals: {
        associations: associations.length,
        existing: associations.filter(a => a.entryPathway === 'existing').length,
        formation: formation.length,
        unregistered: associations.filter(a => !a.registration).length,
        activeRounds: rounds.length,
      },
      rounds, statusCounts, actionCounts, stageDistribution, domainAverages, formationStages, profiles,
      averageScore: results.length ? Math.round(results.reduce((s, a) => s + a.result.totalScore, 0) / results.length) : null,
      notifications, recent,
    },
  });
});

export default router;
