import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { prisma } from '../lib/prisma.js';
import { authenticate, authorize } from '../middleware/auth.js';
import {
  isStaff, fail, associationScope, assertAssociationAccess, assertCanEditAssociation, audit, userName,
} from '../ilm/access.js';
import { levelLabel } from '../ilm/scoring.js';
import { MODULES } from '../ilm/instrument.js';

const router = Router();
router.use(authenticate);

const associationFields = ['name', 'code', 'state', 'lga', 'community', 'address', 'valueChain', 'yearEstablished', 'associationType'];
const pick = (src, keys) => Object.fromEntries(keys.filter(k => src[k] !== undefined).map(k => [k, src[k] === '' ? null : src[k]]));
const ANSWERS = ['yes', 'no', 'not_yet_registered'];

// Registration Status (Setup): CAC Yes/No; NASC (seed producers) Yes/No + year.
// The formation pathway additionally allows "Not yet registered".
function parseRegistration(reg, pathway) {
  if (!reg || typeof reg !== 'object') fail('Complete the registration status (CAC and, for seed producers, NASC).');
  const allowed = pathway === 'formation' ? ANSWERS : ['yes', 'no'];
  if (!allowed.includes(reg.cacStatus)) fail('Select the CAC registration status.');
  const isSeedProducer = !!reg.isSeedProducer;
  let nascStatus = null; let nascYear = null;
  if (isSeedProducer) {
    if (!allowed.includes(reg.nascStatus)) fail('Select the NASC registration status for this seed producer.');
    nascStatus = reg.nascStatus;
    if (nascStatus === 'yes') {
      nascYear = Number(reg.nascYear);
      if (!Number.isInteger(nascYear) || nascYear < 1900 || nascYear > new Date().getFullYear()) fail('Enter the year of NASC registration.');
    }
  }
  return { cacStatus: reg.cacStatus, isSeedProducer, nascStatus, nascYear };
}

// GET /api/associations
router.get('/', async (req, res) => {
  const { page = 1, limit = 50, search, state, pathway } = req.query;
  const where = {
    deletedAt: null,
    ...(await associationScope(req.user)),
    ...(state && { state }),
    ...(pathway && { entryPathway: pathway }),
    ...(search && { name: { contains: search, mode: 'insensitive' } }),
  };
  const [associations, total] = await Promise.all([
    prisma.association.findMany({
      where,
      include: {
        registration: true,
        formationProfile: { select: { formationStatus: true, proposedName: true } },
        lqorAssessments: {
          orderBy: { createdAt: 'desc' }, take: 1,
          select: { id: true, status: true, round: { select: { title: true } }, result: { select: { totalScore: true, rbetStage: true, band: true } } },
        },
        _count: { select: { blueprints: true, diagnoses: true } },
      },
      skip: (page - 1) * limit, take: +limit, orderBy: { name: 'asc' },
    }),
    prisma.association.count({ where }),
  ]);
  res.json({ success: true, data: associations, meta: { total, page: +page, limit: +limit } });
});

// POST /api/associations — Setup (Super Admin / Program Manager)
router.post('/', authorize('create_association'), [body('name').notEmpty(), body('state').notEmpty()], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
  const pathway = req.body.entryPathway;
  if (!['existing', 'formation'].includes(pathway)) fail('Select the Association Type / Entry Pathway.');
  const registration = parseRegistration(req.body.registration, pathway);
  const association = await prisma.$transaction(async tx => {
    const a = await tx.association.create({
      data: {
        ...pick(req.body, associationFields), entryPathway: pathway, createdById: req.user.id,
        registration: { create: { ...registration, completedById: req.user.id } },
      },
      include: { registration: true },
    });
    await audit(tx, req.user.id, 'create', 'association', a.id, null, { pathway, registration });
    return a;
  });
  res.status(201).json({ success: true, data: association });
});

// POST /api/associations/import — bulk registration from a spreadsheet (rows parsed by the
// client). Every row is validated first; with dryRun nothing is written. Rows are created
// together, so a failure leaves no partial import.
const truthy = v => ['yes', 'y', 'true', '1'].includes(String(v ?? '').trim().toLowerCase());
const answer = v => {
  const t = String(v ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return t === 'not_registered' || t === 'not_yet' ? 'not_yet_registered' : t || undefined;
};
router.post('/import', authorize('create_association'), async (req, res) => {
  const rows = Array.isArray(req.body.rows) ? req.body.rows : fail('Provide the rows to import.');
  if (!rows.length || rows.length > 500) fail('Import between 1 and 500 associations at a time.');
  const existing = await prisma.association.findMany({ where: { deletedAt: null }, select: { name: true, state: true, code: true } });
  const seen = new Set(existing.map(a => `${a.name.trim().toLowerCase()}|${a.state.trim().toLowerCase()}`));
  const codes = new Set(existing.map(a => a.code).filter(Boolean));
  const results = rows.map((row, i) => {
    const errors = [];
    const name = String(row.name ?? '').trim();
    const state = String(row.state ?? '').trim();
    if (!name) errors.push('Name is required.');
    if (!state) errors.push('State is required.');
    const pathway = String(row.entryPathway ?? '').trim().toLowerCase();
    if (!['existing', 'formation'].includes(pathway)) errors.push('Entry pathway must be "existing" or "formation".');
    let registration = null;
    try {
      registration = parseRegistration({ cacStatus: answer(row.cacStatus), isSeedProducer: truthy(row.isSeedProducer), nascStatus: answer(row.nascStatus), nascYear: row.nascYear || undefined }, pathway === 'formation' ? 'formation' : 'existing');
    } catch (e) { errors.push(e.message); }
    const key = `${name.toLowerCase()}|${state.toLowerCase()}`;
    if (name && state && seen.has(key)) errors.push('An association with this name already exists in this state.');
    const code = String(row.code ?? '').trim() || null;
    if (code && codes.has(code)) errors.push(`Code ${code} is already in use.`);
    const year = row.yearEstablished ? Number(row.yearEstablished) : null;
    if (year != null && (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear())) errors.push('Year established is not a valid year.');
    if (!errors.length) { seen.add(key); if (code) codes.add(code); }
    const data = {
      name, state, code, lga: String(row.lga ?? '').trim() || null, community: String(row.community ?? '').trim() || null,
      valueChain: String(row.valueChain ?? '').trim() || null, associationType: String(row.associationType ?? '').trim() || null, yearEstablished: year,
    };
    return { row: i + 1, name, errors, data, pathway, registration };
  });
  const invalid = results.filter(r => r.errors.length);
  const summary = results.map(r => ({ row: r.row, name: r.name, errors: r.errors }));
  if (invalid.length || req.body.dryRun) return res.status(invalid.length && !req.body.dryRun ? 400 : 200).json({ success: !invalid.length, data: { valid: results.length - invalid.length, invalid: invalid.length, rows: summary, imported: 0 } });
  await prisma.$transaction(async tx => {
    for (const r of results) {
      const a = await tx.association.create({ data: { ...r.data, entryPathway: r.pathway, createdById: req.user.id, registration: { create: { ...r.registration, completedById: req.user.id } } } });
      await audit(tx, req.user.id, 'import', 'association', a.id, null, { pathway: r.pathway, registration: r.registration });
    }
  }, { timeout: 60000 });
  res.status(201).json({ success: true, data: { valid: results.length, invalid: 0, rows: summary, imported: results.length } });
});

// GET /api/associations/:id — association workspace (journey hub)
router.get('/:id', async (req, res) => {
  await assertAssociationAccess(req.user, req.params.id);
  const association = await prisma.association.findFirstOrThrow({
    where: { id: req.params.id, deletedAt: null },
    include: {
      registration: true,
      members: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true, userRoles: { include: { role: true } } } } } },
      formationProfile: true,
      canvasPlan: { include: { modules: { select: { moduleNo: true, agreedDesign: true, proposedDesign: true, implementationStatus: true, selectedIntervention: true, designStage: true } } } },
      blueprints: { orderBy: { version: 'desc' }, select: { id: true, version: true, approvedAt: true, approvingAuthority: true } },
      roundParticipations: { include: { round: true, facilitator: userName } },
      lqorAssessments: {
        orderBy: { createdAt: 'desc' },
        include: {
          round: { select: { id: true, title: true, roundType: true, startDate: true, endDate: true } },
          assignedTo: userName,
          result: { select: { totalScore: true, band: true, rbetStage: true, womenPct: true, youthPct: true } },
          _count: { select: { positions: true, responses: true } },
        },
      },
      diagnoses: { select: { id: true, status: true, canvasModules: true, assessmentId: true } },
      actionPlans: { where: { kind: { in: ['founding', 'improvement'] } }, select: { id: true, kind: true, status: true, progressPercent: true, updates: { select: { id: true }, take: 1 } } },
    },
  });
  res.json({ success: true, data: association });
});

// PUT /api/associations/:id
router.put('/:id', authorize('edit_association'), async (req, res) => {
  const current = await prisma.association.findUniqueOrThrow({
    where: { id: req.params.id }, include: { registration: true, _count: { select: { lqorAssessments: true } }, canvasPlan: true },
  });
  const pathway = req.body.entryPathway ?? current.entryPathway;
  if (pathway !== current.entryPathway && (current._count.lqorAssessments || current.canvasPlan)) {
    fail('The entry pathway cannot change once an assessment or Canvas exists; it is retained as part of the association history.', 409);
  }
  const data = { ...pick(req.body, associationFields), entryPathway: pathway };
  const registration = req.body.registration ? parseRegistration(req.body.registration, pathway) : null;
  const association = await prisma.$transaction(async tx => {
    const a = await tx.association.update({
      where: { id: req.params.id },
      data: {
        ...data,
        ...(registration && { registration: { upsert: { create: { ...registration, completedById: req.user.id }, update: { ...registration, completedById: req.user.id } } } }),
      },
      include: { registration: true },
    });
    await audit(tx, req.user.id, 'update', 'association', a.id, { pathway: current.entryPathway, registration: current.registration }, { pathway, registration });
    return a;
  });
  res.json({ success: true, data: association });
});

// DELETE /api/associations/:id
router.delete('/:id', authorize('delete_association'), async (req, res) => {
  await prisma.association.update({ where: { id: req.params.id }, data: { deletedAt: new Date() } });
  res.json({ success: true, message: 'Association deleted' });
});

// PUT /api/associations/:id/members — assign facilitators / association leaders
router.put('/:id/members', async (req, res) => {
  if (!isStaff(req.user)) fail('Only program staff can assign association participants.', 403);
  const ids = [...new Set(Array.isArray(req.body.userIds) ? req.body.userIds : [])];
  const eligible = await prisma.user.count({
    where: { id: { in: ids }, deletedAt: null, userRoles: { some: { role: { code: { in: ['facilitator', 'association_leader'] } } } } },
  });
  if (eligible !== ids.length) fail('Only facilitators and association leaders can be assigned.');
  await prisma.$transaction([
    prisma.associationMember.deleteMany({ where: { associationId: req.params.id, userId: { notIn: ids } } }),
    ...ids.map(userId => prisma.associationMember.upsert({
      where: { associationId_userId: { associationId: req.params.id, userId } }, update: {}, create: { associationId: req.params.id, userId },
    })),
  ]);
  await audit(null, req.user.id, 'assign_members', 'association', req.params.id, null, { userIds: ids });
  res.json({ success: true });
});

// ─── New Association / Cooperative Formation ─────────────────────────────────
const FP_INTS = ['intendedAdultFemale', 'intendedAdultMale', 'intendedYouthFemale', 'intendedYouthMale', 'femalePwd', 'malePwd', 'youthAgeMin', 'youthAgeMax'];

// PUT /api/associations/:id/formation-profile
router.put('/:id/formation-profile', async (req, res) => {
  await assertCanEditAssociation(req.user, req.params.id);
  const association = await prisma.association.findUniqueOrThrow({ where: { id: req.params.id } });
  if (association.entryPathway !== 'formation') fail('The Formation Profile applies to the New Association / Cooperative Formation pathway.');
  const b = req.body;
  const text = k => (typeof b[k] === 'string' && b[k].trim()) || fail(`Enter: ${k.replace(/([A-Z])/g, ' $1').toLowerCase()}.`);
  const ints = Object.fromEntries(FP_INTS.map(k => {
    const v = Number(b[k]);
    if (!Number.isInteger(v) || v < 0) fail('Enter whole numbers for all intended membership, PWD and youth age fields.');
    return [k, v];
  }));
  if (ints.youthAgeMin > ints.youthAgeMax) fail('The youth age range is invalid.');
  if (ints.femalePwd > ints.intendedAdultFemale + ints.intendedYouthFemale || ints.malePwd > ints.intendedAdultMale + ints.intendedYouthMale) fail('PWD members must be within intended membership.');
  if (!['planning', 'forming', 'formally_constituted', 'newly_operational'].includes(b.formationStatus)) fail('Select the formation status.');
  const data = {
    proposedName: text('proposedName'), associationType: text('associationType'), designTeam: text('designTeam'),
    formationStatus: b.formationStatus, ...ints,
    intendedTotalMembers: ints.intendedAdultFemale + ints.intendedAdultMale + ints.intendedYouthFemale + ints.intendedYouthMale,
    updatedById: req.user.id,
  };
  const registration = b.registration ? parseRegistration(b.registration, 'formation') : null;
  const profile = await prisma.$transaction(async tx => {
    const before = await tx.formationProfile.findUnique({ where: { associationId: req.params.id } });
    const p = await tx.formationProfile.upsert({ where: { associationId: req.params.id }, create: { ...data, associationId: req.params.id }, update: data });
    if (registration) {
      await tx.associationRegistration.upsert({
        where: { associationId: req.params.id }, create: { ...registration, associationId: req.params.id, completedById: req.user.id }, update: registration,
      });
    }
    if (!association.associationType) await tx.association.update({ where: { id: req.params.id }, data: { associationType: data.associationType } });
    await audit(tx, req.user.id, before ? 'update' : 'create', 'formation_profile', p.id, before, data);
    return p;
  });
  res.json({ success: true, data: profile });
});

// POST /api/associations/:id/establish-leadership — Transition from Formation Mode
router.post('/:id/establish-leadership', async (req, res) => {
  await assertCanEditAssociation(req.user, req.params.id);
  const a = await prisma.association.findUniqueOrThrow({
    where: { id: req.params.id }, include: { formationProfile: true, blueprints: { orderBy: { version: 'desc' }, take: 1 } },
  });
  if (a.entryPathway !== 'formation') fail('Only associations on the formation pathway transition to assessment mode.');
  if (a.leadershipEstablishedAt) fail('Leadership has already been recorded as established.', 409);
  if (!a.blueprints.length) fail('Approve the Canvas design to generate a Founding Inclusive Leadership Blueprint first.');
  if (!['formally_constituted', 'newly_operational'].includes(a.formationProfile?.formationStatus)) fail('Set the formation status to formally constituted or newly operational first.');
  const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
  if (!note) fail('Confirm that leadership positions are established and actual office holders are in place.');
  const updated = await prisma.association.update({
    where: { id: a.id }, data: { leadershipEstablishedAt: new Date(), leadershipEstablishedById: req.user.id, leadershipEstablishedNote: note },
  });
  await audit(null, req.user.id, 'establish_leadership', 'association', a.id, null, { note, blueprintId: a.blueprints[0].id });
  res.json({ success: true, data: updated });
});

// GET /api/associations/:id/blueprints/:blueprintId — blueprint, founding plan, design vs actual
router.get('/:id/blueprints/:blueprintId', async (req, res) => {
  await assertAssociationAccess(req.user, req.params.id);
  const blueprint = await prisma.foundingBlueprint.findFirstOrThrow({
    where: { id: req.params.blueprintId, associationId: req.params.id },
    include: { actionPlans: { orderBy: { canvasModuleNo: 'asc' }, include: { updates: { orderBy: { updatedAt: 'desc' } } } } },
  });
  const linked = await prisma.lqorAssessment.findFirst({
    where: { associationId: req.params.id, blueprintId: blueprint.id, status: 'approved' },
    orderBy: { approvedAt: 'asc' },
    include: { positions: { orderBy: { sortOrder: 'asc' } }, result: true, round: { select: { title: true } } },
  });
  res.json({ success: true, data: { blueprint, comparison: linked ? compareDesign(blueprint, linked) : null } });
});

// Design Intent → Actual Leadership Structure
function compareDesign(blueprint, assessment) {
  const design = blueprint.snapshot?.modules?.[1]?.designData ?? {};
  const intended = Array.isArray(design.positions) ? design.positions : [];
  const actual = assessment.positions.filter(p => p.keyDecisionRole > 1);
  const youth = age => age >= 18 && age <= 35;
  const rows = intended.map(pos => {
    const match = actual.find(p => p.title.trim().toLowerCase() === String(pos.title || '').trim().toLowerCase());
    const gaps = [];
    if (!match) gaps.push('Position not established');
    else {
      if (pos.intendedSex && pos.intendedSex !== 'any' && pos.intendedSex !== match.sex) gaps.push(`Intended ${pos.intendedSex}, held by ${match.sex}`);
      if (pos.intendedAgeGroup === 'youth' && !youth(match.age)) gaps.push('Intended youth, held by adult');
      if (pos.intendedAgeGroup === 'adult' && youth(match.age)) gaps.push('Intended adult, held by youth');
      if (pos.intendedPwd && !match.isPwd) gaps.push('Intended PWD-held');
    }
    return { title: pos.title, intended: pos, actual: match ? { sex: match.sex, age: match.age, isPwd: match.isPwd, level: match.keyDecisionRole } : null, gaps };
  });
  const targets = design.representationTargets ?? {};
  const actualPct = { women: assessment.result?.womenPct, youth: assessment.result?.youthPct, pwd: assessment.result?.pwdPct };
  return {
    assessmentId: assessment.id, round: assessment.round.title, positions: rows,
    representation: ['women', 'youth', 'pwd'].map(g => ({
      group: g, intended: targets[g] ?? null, actual: actualPct[g] ?? null,
      gap: targets[g] != null && actualPct[g] != null ? Math.round((actualPct[g] - targets[g]) * 10) / 10 : null,
    })),
    powerConfiguration: design.powerConfiguration ?? [],
    implementationGaps: rows.filter(r => r.gaps.length).length,
  };
}

// GET /api/associations/:id/progress — Baseline → Intervention → Follow up
router.get('/:id/progress', async (req, res) => {
  await assertAssociationAccess(req.user, req.params.id);
  const [assessments, actions, association] = await Promise.all([
    prisma.lqorAssessment.findMany({
      where: { associationId: req.params.id, status: 'approved' },
      include: { round: { select: { id: true, title: true, roundType: true, startDate: true } }, result: true },
    }),
    prisma.actionPlan.findMany({ where: { associationId: req.params.id, kind: { in: ['founding', 'improvement'] } }, select: { id: true, status: true, createdAt: true, completedAt: true, kind: true } }),
    prisma.association.findUniqueOrThrow({ where: { id: req.params.id }, select: { name: true, entryPathway: true, leadershipEstablishedAt: true, formationProfile: { select: { formationStatus: true } }, blueprints: { select: { id: true, version: true, approvedAt: true } } } }),
  ]);
  const points = assessments
    .sort((x, y) => new Date(x.round.startDate) - new Date(y.round.startDate) || x.attempt - y.attempt)
    .map((a, i) => {
      const r = a.result;
      const domains = Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map(c => [c, r[`domain${c}`]]));
      const nextDate = assessments[i + 1]?.approvedAt;
      return {
        assessmentId: a.id, round: a.round, label: i === 0 ? 'Baseline' : 'Follow up', approvedAt: a.approvedAt,
        totalScore: r.totalScore, band: r.band, stage: r.rbetStage, womenPct: r.womenPct, youthPct: r.youthPct, adultWomenPct: r.adultWomenPct, pwdPct: r.pwdPct,
        domains, influence: levelLabel(Math.round((r.domainB / 20) * 100)), structuralCategory: r.structuralCategory,
        actionsCompletedBefore: actions.filter(x => x.completedAt && new Date(x.completedAt) <= new Date(nextDate || Date.now())).length,
      };
    });
  res.json({
    success: true,
    data: {
      association, points,
      intervention: {
        total: actions.length, completed: actions.filter(a => a.status === 'completed').length,
        inProgress: actions.filter(a => a.status === 'in_progress').length,
      },
      change: points.length >= 2 ? {
        totalScore: [points[0].totalScore, points.at(-1).totalScore],
        womenPct: [points[0].womenPct, points.at(-1).womenPct],
        youthPct: [points[0].youthPct, points.at(-1).youthPct],
        influence: [points[0].influence, points.at(-1).influence],
      } : null,
      modules: MODULES.map(m => ({ no: m.no, title: m.title })),
    },
  });
});

export default router;
