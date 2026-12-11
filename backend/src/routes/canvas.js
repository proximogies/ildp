// Component Two: Inclusive Leadership Model Canvas — one shared Canvas per association.
// Formation Mode designs the system before it exists; Existing mode diagnoses and redesigns.
import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { isStaff, fail, assertAssociationAccess, assertCanEditAssociation, audit, userName } from '../ilm/access.js';
import { MODULES, FOUNDING_ACTIONS } from '../ilm/instrument.js';

const router = Router();
router.use(authenticate);

const FORMATION_FIELDS = ['designStage', 'proposedDesign', 'agreedDesign', 'implementationStatus', 'implementationNotes'];
const PLANNING_FIELDS = ['currentSituation', 'evidence', 'desiredState', 'gap', 'interventionOptions', 'selectedIntervention', 'responsiblePerson', 'timeline', 'indicator', 'baseline', 'target', 'status', 'progressUpdate', 'implementationEvidence'];
const TRACKED = ['proposedDesign', 'agreedDesign', 'implementationStatus', 'designData', 'selectedIntervention', 'desiredState', 'gap'];
const STAGES = ['explore', 'discuss', 'decide', 'approve', 'implement'];
const IMPL = ['not_started', 'in_progress', 'implemented'];

// Determines whether the Canvas is available and in which mode.
async function availability(associationId) {
  const a = await prisma.association.findFirstOrThrow({
    where: { id: associationId, deletedAt: null }, include: { formationProfile: true, registration: true, canvasPlan: true },
  });
  const approved = await prisma.lqorAssessment.findFirst({
    where: { associationId, status: 'approved' }, orderBy: { approvedAt: 'desc' }, include: { result: true, positions: { orderBy: { sortOrder: 'asc' } }, round: { select: { id: true, title: true } } },
  });
  if (approved) return { association: a, mode: 'existing', latest: approved };
  if (a.entryPathway === 'formation') {
    if (!a.formationProfile) return { association: a, blocked: 'Complete the Formation Profile first. The Canvas is the primary starting component for a new association.' };
    return { association: a, mode: 'formation', latest: null };
  }
  return { association: a, blocked: 'For an existing association the Canvas opens after the LQoR assessment is approved and the diagnosis is generated.' };
}

async function ensureCanvas(associationId, mode, sourceAssessmentId) {
  let canvas = await prisma.canvasPlan.findUnique({ where: { associationId } });
  if (!canvas) {
    canvas = await prisma.canvasPlan.create({
      data: { associationId, mode, sourceAssessmentId, modules: { create: MODULES.map(m => ({ moduleNo: m.no })) } },
    });
  } else if (canvas.mode !== mode || (sourceAssessmentId && canvas.sourceAssessmentId !== sourceAssessmentId)) {
    canvas = await prisma.canvasPlan.update({ where: { id: canvas.id }, data: { mode, sourceAssessmentId: sourceAssessmentId ?? canvas.sourceAssessmentId } });
  }
  return canvas;
}

// LQoR data surfaced inside each module so users never re-enter it.
function lqorContext(latest) {
  if (!latest?.result) return null;
  const r = latest.result;
  const s = r.structural;
  const byNo = Object.fromEntries((r.itemScores || []).map(i => [i.no, i.score]));
  const d = Object.fromEntries((r.domainScores || []).map(x => [x.code, x]));
  return {
    assessmentId: latest.id, round: latest.round, totalScore: r.totalScore, band: r.band, stage: r.rbetStage,
    modules: {
      1: { positions: latest.positions.filter(p => p.keyDecisionRole > 1).map(p => ({ title: p.title, sex: p.sex, age: p.age, isPwd: p.isPwd, level: p.keyDecisionRole })), selectionMethod: latest.selectionMethod, domainB: d.B, item8: byNo[8], structuralCategory: r.structuralCategory },
      2: { women: s.women.representation, youth: s.youth.representation, pwd: s.pwd.representation, domainA: d.A },
      3: { item11: byNo[11], item19: byNo[19], domainC: d.C },
      4: { item1: byNo[1], item10: byNo[10] },
      5: { item3: byNo[3], item13: byNo[13], item15: byNo[15], domainD: d.D },
      6: { item18: byNo[18], selectionMethod: latest.selectionMethod },
      9: { item17: byNo[17], item19: byNo[19], item20: byNo[20], domainE: d.E, youthKey: s.youth.key },
      10: { totalScore: r.totalScore, stage: r.rbetStage },
    },
  };
}

// GET /api/canvas/:associationId
router.get('/:associationId', async (req, res) => {
  const { associationId } = req.params;
  await assertAssociationAccess(req.user, associationId);
  const av = await availability(associationId);
  if (av.blocked) return res.json({ success: true, data: { available: false, reason: av.blocked, association: { id: av.association.id, name: av.association.name, entryPathway: av.association.entryPathway } } });
  const canvas = await ensureCanvas(associationId, av.mode, av.latest?.id);
  const [full, diagnoses, actions, blueprints] = await Promise.all([
    prisma.canvasPlan.findUniqueOrThrow({
      where: { id: canvas.id },
      include: { modules: { orderBy: { moduleNo: 'asc' }, include: { contributions: { include: { author: userName }, orderBy: { createdAt: 'asc' } }, _count: { select: { revisions: true } } } } },
    }),
    prisma.diagnosis.findMany({ where: { associationId }, include: { recommendations: true, assessment: { select: { id: true, round: { select: { title: true } } } } }, orderBy: { createdAt: 'desc' } }),
    prisma.actionPlan.findMany({ where: { associationId, kind: { in: ['founding', 'improvement'] } }, select: { id: true, title: true, status: true, canvasModuleNo: true, diagnosisId: true, kind: true, progressPercent: true, dueDate: true } }),
    prisma.foundingBlueprint.findMany({ where: { associationId }, orderBy: { version: 'desc' }, select: { id: true, version: true, approvedAt: true, approvingAuthority: true } }),
  ]);
  const a = av.association;
  let canEdit = true;
  try { await assertCanEditAssociation(req.user, associationId); } catch { canEdit = false; }
  res.json({
    success: true,
    data: {
      available: true, canvas: full, mode: av.mode, diagnoses, actions, blueprints, lqor: lqorContext(av.latest),
      association: { id: a.id, name: a.name, entryPathway: a.entryPathway, leadershipEstablishedAt: a.leadershipEstablishedAt, formationProfile: a.formationProfile },
      permissions: { edit: canEdit, staff: isStaff(req.user) },
    },
  });
});

// PUT /api/canvas/:associationId/modules/:no
router.put('/:associationId/modules/:no', async (req, res) => {
  const { associationId } = req.params;
  const no = Number(req.params.no);
  await assertCanEditAssociation(req.user, associationId);
  const canvas = await prisma.canvasPlan.findUniqueOrThrow({ where: { associationId } });
  const entry = await prisma.canvasModuleEntry.findUniqueOrThrow({ where: { canvasPlanId_moduleNo: { canvasPlanId: canvas.id, moduleNo: no } } });
  const b = req.body;
  const data = {};
  for (const k of [...FORMATION_FIELDS, ...PLANNING_FIELDS]) {
    if (b[k] === undefined) continue;
    data[k] = typeof b[k] === 'string' ? b[k].trim() || null : null;
  }
  if (data.designStage !== undefined && !STAGES.includes(data.designStage)) fail('Unknown design stage.');
  if (data.designStage === null) delete data.designStage;
  if (data.implementationStatus !== undefined && !IMPL.includes(data.implementationStatus)) fail('Unknown implementation status.');
  if (data.implementationStatus === null) delete data.implementationStatus;
  if (b.designData !== undefined) {
    if (b.designData !== null && (typeof b.designData !== 'object' || Array.isArray(b.designData))) fail('Invalid structured design data.');
    data.designData = b.designData;
  }
  if (data.agreedDesign && STAGES.indexOf(data.designStage ?? entry.designStage) < STAGES.indexOf('decide')) data.designStage = 'decide';

  const changed = TRACKED.some(k => k in data && JSON.stringify(data[k] ?? null) !== JSON.stringify(entry[k] ?? null));
  const updated = await prisma.$transaction(async tx => {
    // Preserve the previous state so intended and actual arrangements can be compared.
    if (changed) {
      const { id, canvasPlanId, updatedAt, ...snapshot } = entry;
      await tx.canvasModuleRevision.create({ data: { entryId: entry.id, version: entry.version, snapshot, changedById: req.user.id } });
    }
    const u = await tx.canvasModuleEntry.update({
      where: { id: entry.id }, data: { ...data, updatedById: req.user.id, ...(changed && { version: entry.version + 1 }) },
    });
    if (changed) await audit(tx, req.user.id, 'update', 'canvas_module', entry.id, null, { moduleNo: no, fields: Object.keys(data), version: u.version });
    return u;
  });
  res.json({ success: true, data: updated });
});

// GET /api/canvas/:associationId/modules/:no/revisions
router.get('/:associationId/modules/:no/revisions', async (req, res) => {
  await assertAssociationAccess(req.user, req.params.associationId);
  const canvas = await prisma.canvasPlan.findUniqueOrThrow({ where: { associationId: req.params.associationId } });
  const entry = await prisma.canvasModuleEntry.findUniqueOrThrow({ where: { canvasPlanId_moduleNo: { canvasPlanId: canvas.id, moduleNo: Number(req.params.no) } } });
  const revisions = await prisma.canvasModuleRevision.findMany({ where: { entryId: entry.id }, orderBy: { version: 'desc' } });
  res.json({ success: true, data: revisions });
});

// POST /api/canvas/:associationId/modules/:no/contributions — individual member inputs
router.post('/:associationId/modules/:no/contributions', async (req, res) => {
  await assertAssociationAccess(req.user, req.params.associationId);
  const kind = req.body.kind;
  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  if (!['suggestion', 'observation', 'concern', 'alternative'].includes(kind) || !text) fail('Enter your suggestion, observation, concern or alternative.');
  const canvas = await prisma.canvasPlan.findUniqueOrThrow({ where: { associationId: req.params.associationId } });
  const entry = await prisma.canvasModuleEntry.findUniqueOrThrow({ where: { canvasPlanId_moduleNo: { canvasPlanId: canvas.id, moduleNo: Number(req.params.no) } } });
  const c = await prisma.canvasContribution.create({ data: { entryId: entry.id, authorId: req.user.id, kind, text }, include: { author: userName } });
  if (entry.designStage === 'explore') await prisma.canvasModuleEntry.update({ where: { id: entry.id }, data: { designStage: 'discuss' } });
  res.status(201).json({ success: true, data: c });
});

// POST /api/canvas/:associationId/approve — Formation Mode approval → Founding Blueprint
router.post('/:associationId/approve', async (req, res) => {
  const { associationId } = req.params;
  await assertCanEditAssociation(req.user, associationId);
  const authority = typeof req.body.approvingAuthority === 'string' ? req.body.approvingAuthority.trim() : '';
  if (!authority) fail('Record the responsible founding authority or group that approved the design.');
  const a = await prisma.association.findUniqueOrThrow({ where: { id: associationId }, include: { formationProfile: true, registration: true } });
  if (a.entryPathway !== 'formation') fail('Founding Blueprints apply to the formation pathway.');
  const canvas = await prisma.canvasPlan.findUniqueOrThrow({ where: { associationId }, include: { modules: { orderBy: { moduleNo: 'asc' } } } });
  const missing = canvas.modules.filter(m => !m.agreedDesign);
  if (missing.length) fail(`Record the agreed design for every module before approval. Missing: ${missing.map(m => m.moduleNo).join(', ')}.`);
  const last = await prisma.foundingBlueprint.findFirst({ where: { associationId }, orderBy: { version: 'desc' } });
  if (last && canvas.modules.every(m => last.snapshot.modules?.[m.moduleNo]?.version === m.version)) fail('This Canvas design already has an approved blueprint. Change the agreed design to approve a new version.', 409);

  const blueprint = await prisma.$transaction(async tx => {
    const snapshot = {
      formationProfile: a.formationProfile, registration: a.registration,
      modules: Object.fromEntries(canvas.modules.map(m => [m.moduleNo, {
        title: MODULES.find(x => x.no === m.moduleNo).title, version: m.version,
        proposedDesign: m.proposedDesign, agreedDesign: m.agreedDesign, designData: m.designData,
      }])),
    };
    const bp = await tx.foundingBlueprint.create({
      data: { associationId, canvasPlanId: canvas.id, version: (last?.version ?? 0) + 1, approvingAuthority: authority, approvedById: req.user.id, snapshot },
    });
    await tx.canvasPlan.update({ where: { id: canvas.id }, data: { approvedAt: new Date(), approvedById: req.user.id, approvingAuthority: authority } });
    await tx.canvasModuleEntry.updateMany({ where: { canvasPlanId: canvas.id, designStage: { in: ['explore', 'discuss', 'decide'] } }, data: { designStage: 'approve' } });
    // Founding Action Plan generated from the agreed Canvas design.
    const existing = await tx.actionPlan.findMany({ where: { associationId, kind: 'founding' }, select: { canvasModuleNo: true, gap: true } });
    for (const t of FOUNDING_ACTIONS) {
      if (existing.some(e => e.canvasModuleNo === t.module && e.gap === t.gap)) continue;
      await tx.actionPlan.create({
        data: {
          associationId, kind: 'founding', blueprintId: bp.id, canvasModuleNo: t.module, sourceIndicator: `Founding Blueprint v${bp.version} · Canvas module ${t.module}`,
          gap: t.gap, title: t.action, description: canvas.modules.find(m => m.moduleNo === t.module)?.agreedDesign ?? null,
          responsiblePerson: t.responsible, timeline: t.timeline, indicatorText: t.indicator, baseline: t.baseline, target: t.target,
          createdById: req.user.id,
        },
      });
    }
    await audit(tx, req.user.id, 'approve', 'founding_blueprint', bp.id, null, { version: bp.version, authority });
    return bp;
  });
  res.status(201).json({ success: true, data: blueprint });
});

export default router;
