// End-to-end API test of the GY-ILM workflow. Run against a THROWAWAY database only: it
// creates users, associations, rounds and assessments.
//   DATABASE_URL=postgres://… API_URL=http://localhost:9100/api npm run test:e2e
// The API must be running against the same freshly migrated and seeded database.
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

if (!process.env.DATABASE_URL) { console.error('Set DATABASE_URL to the throwaway test database.'); process.exit(2); }
if (process.env.E2E_CONFIRM !== 'yes' && !/localhost|127\.0\.0\.1|postgres:/.test(process.env.DATABASE_URL)) {
  console.error('Refusing to run against a non-local database. Set E2E_CONFIRM=yes if this really is a throwaway database.'); process.exit(2);
}
const prisma = new PrismaClient();
const BASE = process.env.API_URL || 'http://localhost:9100/api';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@ildp.org';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@1234';
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };

async function user(email, role) {
  const r = await prisma.role.findUnique({ where: { code: role } });
  const u = await prisma.user.upsert({ where: { email }, update: {}, create: { email, firstName: role, lastName: 'Test', passwordHash: await bcrypt.hash('Pass@1234', 4), status: 'active' } });
  await prisma.userRole.upsert({ where: { userId_roleId: { userId: u.id, roleId: r.id } }, update: {}, create: { userId: u.id, roleId: r.id } });
  return u;
}
async function login(email, password = 'Pass@1234') {
  const r = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const j = await r.json();
  return (method, path, body) => fetch(`${BASE}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${j.token}` }, body: body ? JSON.stringify(body) : undefined })
    .then(async res => ({ status: res.status, body: res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text() }));
}

const admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
const pmU = await user('pm@test.org', 'program_manager');
const facU = await user('fac@test.org', 'facilitator');
const leadU = await user('lead@test.org', 'association_leader');
const revU = await user('rev@test.org', 'reviewer');
const pm = await login('pm@test.org'); const fac = await login('fac@test.org'); const lead = await login('lead@test.org'); const rev = await login('rev@test.org');

// ── Setup ──
let r = await admin('POST', '/associations', { name: 'Akinyele Seed Growers', state: 'Oyo', entryPathway: 'existing', associationType: 'Seed producers cooperative', registration: { cacStatus: 'not_yet_registered' } });
ok(r.status === 400, 'existing pathway rejects "not yet registered" CAC');
r = await admin('POST', '/associations', { name: 'Akinyele Seed Growers', state: 'Oyo', entryPathway: 'existing', associationType: 'Seed producers cooperative', registration: { cacStatus: 'yes', isSeedProducer: true, nascStatus: 'yes' } });
ok(r.status === 400, 'NASC yes requires year');
r = await admin('POST', '/associations', { name: 'Akinyele Seed Growers', state: 'Oyo', entryPathway: 'existing', associationType: 'Seed producers cooperative', registration: { cacStatus: 'yes', isSeedProducer: true, nascStatus: 'yes', nascYear: 2019 } });
ok(r.status === 201 && r.body.data.registration.nascYear === 2019, 'create existing association with registration');
const assocId = r.body.data.id;
r = await admin('PUT', `/associations/${assocId}/members`, { userIds: [facU.id, leadU.id] });
ok(r.status === 200, 'assign facilitator + leader');

// ── Round ──
r = await fac('POST', '/assessment-rounds', { title: 'Q1 2026', startDate: '2026-01-01', endDate: '2026-03-31' });
ok(r.status === 403, 'facilitator cannot create rounds');
r = await pm('POST', '/assessment-rounds', { title: 'Q1 2026', period: 'Q1 2026', roundType: 'baseline', startDate: '2026-01-01', endDate: '2026-12-31' });
ok(r.status === 201, 'PM creates round');
const roundId = r.body.data.id;
r = await pm('PUT', `/assessment-rounds/${roundId}/participants`, { participants: [{ associationId: assocId, facilitatorId: facU.id, deadline: '2026-12-20' }] });
ok(r.status === 200 && r.body.data.participants.length === 1, 'participants with facilitator + deadline');
r = await fac('POST', '/assessments', { associationId: assocId, roundId });
ok(r.status === 400, 'cannot create assessment in a draft round');
await pm('POST', `/assessment-rounds/${roundId}/activate`);

// ── Assessment ──
r = await fac('POST', '/assessments', { associationId: assocId, roundId });
ok(r.status === 201, 'facilitator creates assessment');
const aid = r.body.data.id;
r = await fac('POST', '/assessments', { associationId: assocId, roundId });
ok(r.status === 409, 'second assessment for same association+round blocked');
r = await pm('POST', '/assessments', { associationId: assocId, roundId });
ok(r.status === 409, 'PM without exception reason also blocked');

const table1 = { associationName: 'Akinyele Seed Growers', associationType: 'Seed producers cooperative', adultFemaleMembers: 40, adultMaleMembers: 60, youthFemaleMembers: 30, youthMaleMembers: 20, femalePwdMembers: 3, malePwdMembers: 2, adultFemaleLeaders: 1, adultMaleLeaders: 3, youthFemaleLeaders: 1, youthMaleLeaders: 1, selectionMethod: 'election', youthAgeMin: 18, youthAgeMax: 35 };
const positions = [
  { title: 'Chairman', sex: 'male', age: 55, keyDecisionRole: 4 },
  { title: 'Secretary', sex: 'male', age: 48, keyDecisionRole: 4 },
  { title: 'Vice chairman', sex: 'male', age: 50, keyDecisionRole: 3 },
  { title: 'Treasurer', sex: 'female', age: 45, keyDecisionRole: 3 },
  { title: 'Assistant Secretary', sex: 'female', age: 28, keyDecisionRole: 2, isPwd: true },
  { title: 'PRO', sex: 'male', age: 30, keyDecisionRole: 2 },
];
// scores: A=3,3,2,3,3 (14) B=2,2,1,2 (7) C=2,2,3 (7) D=3,3,2,3 (11) E=2,3,2,3 (10) => 49
const scores = [3, 3, 2, 3, 3, 2, 2, 1, 2, 2, 2, 3, 3, 3, 2, 3, 2, 3, 2, 3];
r = await fac('PUT', `/assessments/${aid}`, { ...table1, adultFemaleLeaders: 2, positions, responses: scores.slice(0, 10).map((s, i) => ({ indicatorNo: i + 1, score: s })) });
ok(r.status === 200 && r.body.data.validation.errors.some(e => e.startsWith('Inconsistent totals')), 'inconsistent Table1 vs Table2 totals flagged');
r = await fac('POST', `/assessments/${aid}/submit`);
ok(r.status === 400 && r.body.errors.length > 0, 'submit blocked while invalid / incomplete');
r = await fac('PUT', `/assessments/${aid}`, { ...table1, responses: scores.map((s, i) => ({ indicatorNo: i + 1, score: s, observation: i === 7 ? 'Women mostly in supportive roles' : null })) });
ok(r.status === 200 && r.body.data.validation.errors.length === 0 && r.body.data.completeness === 100, `valid draft, completeness ${r.body.data?.completeness}`);
r = await lead('PUT', `/assessments/${aid}`, { associationName: 'X' });
ok(r.status === 403, 'non-assignee cannot edit');
r = await fac('POST', `/assessments/${aid}/submit`);
ok(r.status === 200, 'facilitator submits');
r = await fac('PUT', `/assessments/${aid}`, { associationName: 'changed' });
ok(r.status === 403, 'submitted assessment is locked for editing');

// ── Review: flag then approve ──
r = await fac('POST', `/assessments/${aid}/approve`);
ok(r.status === 403, 'facilitator cannot approve');
r = await rev('POST', `/assessments/${aid}/flag`, {});
ok(r.status === 400, 'flag requires comments');
r = await rev('POST', `/assessments/${aid}/flag`, { comments: 'Confirm the age of the PRO.' });
ok(r.status === 200, 'reviewer flags with comment');
r = await fac('GET', `/assessments/${aid}`);
ok(r.body.data.status === 'flagged' && r.body.data.version === 2 && r.body.data.reviews[0].comments.includes('PRO'), 'flagged → returned, version 2, comment visible');
r = await fac('POST', `/assessments/${aid}/submit`);
ok(r.status === 200, 'resubmit version 2');
r = await rev('POST', `/assessments/${aid}/approve`, { comments: 'OK' });
ok(r.status === 200 && r.body.data.totalScore === 49, `approve → score ${r.body.data?.totalScore}`);

r = await rev('GET', `/assessments/${aid}`);
const res = r.body.data.result;
ok(r.body.data.submissions.length === 2, 'two immutable submission snapshots');
ok(res.band === 'Moderate' && res.rbetStage === 'Benefit', `band ${res.band} / ${res.rbetStage}`);
ok(res.domainA === 14 && res.domainB === 7 && res.domainC === 7 && res.domainD === 11 && res.domainE === 10, 'domain scores A–E');
ok(res.womenPct === 33.3 && res.youthPct === 33.3, `women% ${res.womenPct} youth% ${res.youthPct} (2/6, 2/6)`);
ok(res.structural.women.key.count === 0 && res.structural.youth.key.count === 0, 'no women/youth in top echelon');
ok(res.table9.adultWomenShare.count === 1 && res.table9.adultWomenShare.denominator === 6, 'Table 9 adult women share 1/6');
ok(res.structuralCategory === 'moderate' && res.combinedInterpretation.matchesExpected === true, `Table 8 category ${res.structuralCategory}, matches band`);
ok(res.lacksMeaningfulInfluence === true, 'lacks meaningful influence (Domain B 7/20 = 35%)');
ok(res.mainImprovementArea.startsWith('B.'), `main improvement area ${res.mainImprovementArea}`);
ok(!!res.inclusionProfile.primaryPriority, `primary priority ${res.inclusionProfile.primaryPriority}`);
const codes = r.body.data.diagnoses.map(d => d.ruleCode).sort();
console.log('      diagnoses:', codes.join(', '));
ok(codes.includes('WOMEN_LOW_INFLUENCE') && codes.includes('DOMAIN_B_LOW') && codes.includes('WOMEN_BELOW_THRESHOLD') && codes.includes('MEETINGS_CLASH'), 'expected diagnoses triggered');
ok(r.body.data.diagnoses.every(d => d.roundId === roundId && d.canvasModules.length && d.ruleVersion === 1), 'diagnoses carry round, modules, rule version');
r = await fac('PUT', `/assessments/${aid}`, { associationName: 'Hack' });
ok(r.status === 403, 'approved assessment locked');
r = await pm('PUT', `/assessment-rounds/${roundId}`, { title: 'Renamed' });
ok(r.status === 409, 'round definition locked after approval');

// ── Canvas (existing mode) → recommendation → action ──
r = await fac('GET', `/canvas/${assocId}`);
ok(r.status === 200 && r.body.data.available && r.body.data.mode === 'existing' && r.body.data.canvas.modules.length === 10, 'Canvas opens in existing mode after approval');
ok(r.body.data.lqor.modules[1].positions.length === 6, 'Module 1 current situation pulled from Table 2 (no re-entry)');
const diag = r.body.data.diagnoses.find(d => d.ruleCode === 'WOMEN_LOW_INFLUENCE');
const rec = diag.recommendations[0];
r = await fac('PUT', `/diagnoses/recommendations/${rec.id}`, { decision: 'amended', amendedText: 'Adopt equal voting rights for all executives' });
ok(r.status === 200 && r.body.data.decision === 'amended', 'recommendation amended');
r = await fac('PUT', `/canvas/${assocId}/modules/1`, { desiredState: 'Shared decision making', selectedIntervention: 'Adopt equal voting rights for all executives', designData: { powerConfiguration: ['co_chairs'], coChair: 'yes' } });
ok(r.status === 200 && r.body.data.version === 2, 'module saved with revision');
r = await fac('POST', '/action-plans', { associationId: assocId, canvasModuleNo: 1, diagnosisId: diag.id, diagnosisRecommendationId: rec.id, gap: 'Women have limited influence', responsiblePerson: 'Executive committee', indicatorText: '≥40% women leaders', baseline: '33%', target: '40%', startDate: '2026-12-11', dueDate: '2027-06-11' });
ok(r.status === 201 && r.body.data.sourceIndicator && r.body.data.lqorAssessmentId === aid && r.body.data.roundId === roundId, 'action linked to indicator, assessment, round, module');
const actionId = r.body.data.id;
r = await fac('POST', `/action-plans/${actionId}/updates`, { status: 'completed', updateNote: 'Done' });
ok(r.status === 400, 'completing requires evidence');
r = await fac('PUT', `/action-plans/${actionId}`, { dueDate: '2027-05-01' });
ok(r.status === 200 && r.body.data.updates[0].changes.dueDate, 'date change timestamped as update');
r = await fac('POST', `/action-plans/${actionId}/updates`, { status: 'completed', updateNote: 'Constitution amended', evidence: 'Minutes of AGM 2027-04-10' });
ok(r.status === 201, 'complete with evidence');
r = await pm('POST', `/action-plans/${actionId}/approve`);
ok(r.status === 200, 'PM approves completion');

// ── Formation pathway ──
r = await admin('POST', '/associations', { name: 'Moniya Women & Youth Seed Coop (proposed)', state: 'Oyo', entryPathway: 'formation', registration: { cacStatus: 'not_yet_registered' } });
ok(r.status === 201, 'create formation association (not yet registered allowed)');
const fid = r.body.data.id;
await admin('PUT', `/associations/${fid}/members`, { userIds: [facU.id] });
r = await fac('GET', `/canvas/${fid}`);
ok(r.body.data.available === false, 'Canvas blocked until formation profile');
r = await pm('POST', `/assessment-rounds/${roundId}/activate`);
r = await pm('POST', '/assessments', { associationId: fid, roundId });
ok(r.status === 400 && /formation pathway/.test(r.body.message), 'LQoR blocked for formation association before leadership exists');
r = await fac('PUT', `/associations/${fid}/formation-profile`, { proposedName: 'Moniya Coop', associationType: 'Seed cooperative', formationStatus: 'forming', intendedAdultFemale: 20, intendedAdultMale: 15, intendedYouthFemale: 15, intendedYouthMale: 10, femalePwd: 2, malePwd: 1, youthAgeMin: 18, youthAgeMax: 35, designTeam: 'Founding members + facilitator' });
ok(r.status === 200 && r.body.data.intendedTotalMembers === 60, 'formation profile saved (total auto 60)');
r = await fac('GET', `/canvas/${fid}`);
ok(r.body.data.available && r.body.data.mode === 'formation', 'Canvas opens in formation mode');
r = await fac('POST', `/canvas/${fid}/modules/1/contributions`, { kind: 'suggestion', text: 'Gender balanced co-chairs' });
ok(r.status === 201, 'member contribution recorded');
r = await fac('POST', `/canvas/${fid}/approve`, { approvingAuthority: 'Founding assembly' });
ok(r.status === 400, 'approval blocked until all 10 agreed designs');
for (let m = 1; m <= 10; m++) {
  await fac('PUT', `/canvas/${fid}/modules/${m}`, { proposedDesign: `Proposal ${m}` });
  await fac('PUT', `/canvas/${fid}/modules/${m}`, { agreedDesign: `Agreed ${m}`, ...(m === 1 && { designData: { positions: [{ title: 'Chairperson', intendedSex: 'female' }, { title: 'Co Chairperson', intendedSex: 'male' }, { title: 'Secretary', intendedAgeGroup: 'youth' }], powerConfiguration: ['co_chairs'], representationTargets: { women: 50, youth: 30 } } }) });
}
r = await fac('GET', `/canvas/${fid}/modules/1/revisions`);
ok(r.body.data.length >= 2 && r.body.data.some(x => x.snapshot.proposedDesign === 'Proposal 1'), 'original proposed design preserved in revisions');
r = await fac('POST', `/canvas/${fid}/approve`, { approvingAuthority: 'Founding assembly' });
ok(r.status === 201 && r.body.data.version === 1, 'Founding Blueprint v1 generated');
const bpId = r.body.data.id;
r = await fac('POST', `/canvas/${fid}/approve`, { approvingAuthority: 'Founding assembly' });
ok(r.status === 409, 'no duplicate blueprint without design change');
r = await fac('GET', `/action-plans?associationId=${fid}`);
ok(r.body.data.filter(a => a.kind === 'founding').length === 4, 'Founding Action Plan (4 template actions) generated');
r = await fac('POST', `/associations/${fid}/establish-leadership`, { note: 'Inaugural election held' });
ok(r.status === 400, 'cannot establish leadership while status is "forming"');
await fac('PUT', `/associations/${fid}/formation-profile`, { proposedName: 'Moniya Coop', associationType: 'Seed cooperative', formationStatus: 'formally_constituted', intendedAdultFemale: 20, intendedAdultMale: 15, intendedYouthFemale: 15, intendedYouthMale: 10, femalePwd: 2, malePwd: 1, youthAgeMin: 18, youthAgeMax: 35, designTeam: 'Founding members + facilitator' });
r = await fac('POST', `/associations/${fid}/establish-leadership`, { note: 'Inaugural election held' });
ok(r.status === 200, 'leadership established (transition)');
r = await fac('POST', '/assessments', { associationId: fid, roundId });
ok(r.status === 400 && /not participating/.test(r.body.message), 'facilitator needs association in round');
r = await pm('POST', '/assessments', { associationId: fid, roundId, assignedToId: facU.id });
ok(r.status === 201 && r.body.data.blueprintId === bpId, 'baseline LQoR linked to Founding Blueprint');
const fa = r.body.data.id;
await fac('PUT', `/assessments/${fa}`, { associationName: 'Moniya Coop', associationType: 'Seed cooperative', adultFemaleMembers: 20, adultMaleMembers: 15, youthFemaleMembers: 15, youthMaleMembers: 10, femalePwdMembers: 2, malePwdMembers: 1, adultFemaleLeaders: 1, adultMaleLeaders: 1, youthFemaleLeaders: 0, youthMaleLeaders: 1, selectionMethod: 'election', youthAgeMin: 18, youthAgeMax: 35,
  positions: [{ title: 'Chairperson', sex: 'female', age: 44, keyDecisionRole: 4 }, { title: 'Co Chairperson', sex: 'male', age: 52, keyDecisionRole: 4 }, { title: 'Secretary', sex: 'male', age: 26, keyDecisionRole: 3 }],
  responses: Array.from({ length: 20 }, (_, i) => ({ indicatorNo: i + 1, score: 4 })) });
r = await fac('POST', `/assessments/${fa}/submit`);
ok(r.status === 200, 'formation baseline submitted');
r = await rev('POST', `/assessments/${fa}/approve`);
ok(r.status === 200 && r.body.data.totalScore === 80, 'baseline approved, score 80 (Excellent/Transform)');
r = await fac('GET', `/associations/${fid}/blueprints/${bpId}`);
const cmp = r.body.data.comparison;
ok(cmp && cmp.positions.length === 3 && cmp.positions[0].gaps.length === 0 && cmp.positions[2].gaps.length === 0, 'design vs actual: positions match');
ok(cmp.representation.find(x => x.group === 'women').actual === 33.3, 'design vs actual: women 33.3% vs intended 50%');
r = await fac('GET', `/canvas/${fid}`);
ok(r.body.data.mode === 'existing', 'Canvas remains available, now in refinement mode');

// ── Reassessment ──
r = await pm('POST', '/assessment-rounds', { title: 'Q1 2027 follow-up', roundType: 'reassessment', startDate: '2027-01-01', endDate: '2027-12-31' });
const r2 = r.body.data.id;
await pm('PUT', `/assessment-rounds/${r2}/participants`, { participants: [{ associationId: assocId, facilitatorId: facU.id }] });
await pm('POST', `/assessment-rounds/${r2}/activate`);
r = await fac('POST', '/assessments', { associationId: assocId, roundId: r2 });
ok(r.status === 201 && r.body.data.baselineAssessmentId === aid, 'reassessment linked to baseline');
const a2 = r.body.data.id;
r = await fac('GET', `/assessments/${a2}`);
ok(r.body.data.positions.length === 6, 'reassessment starts from previous register');
await fac('PUT', `/assessments/${a2}`, { ...table1, adultFemaleLeaders: 1, youthFemaleLeaders: 1,
  positions: [{ title: 'Chairman', sex: 'male', age: 55, keyDecisionRole: 4 }, { title: 'Co Chairperson', sex: 'female', age: 45, keyDecisionRole: 4 }, { title: 'Vice chairman', sex: 'male', age: 50, keyDecisionRole: 3 }, { title: 'Secretary', sex: 'male', age: 48, keyDecisionRole: 3 }, { title: 'Assistant Secretary', sex: 'female', age: 28, keyDecisionRole: 2 }, { title: 'PRO', sex: 'male', age: 30, keyDecisionRole: 2 }],
  responses: Array.from({ length: 20 }, (_, i) => ({ indicatorNo: i + 1, score: 3 + (i % 2) })) });
await fac('POST', `/assessments/${a2}/submit`);
r = await rev('POST', `/assessments/${a2}/approve`);
ok(r.status === 200, `follow-up approved (${r.body.data?.totalScore})`);
r = await fac('GET', `/associations/${assocId}/progress`);
ok(r.body.data.points.length === 2 && r.body.data.change.totalScore[0] === 49 && r.body.data.change.totalScore[1] === 70, `progress baseline→follow-up ${JSON.stringify(r.body.data.change)}`);
const base = await prisma.lqorResult.findUnique({ where: { assessmentId: aid } });
ok(base.totalScore === 49, 'baseline result never overwritten');

// ── Dashboard / reports / scope / rules ──
r = await pm('GET', '/dashboard/summary');
ok(r.status === 200 && r.body.data.statusCounts.approved === 3 && r.body.data.profiles.length === 2, 'dashboard counts + profiles');
r = await pm('GET', `/reports/round/${roundId}`);
ok(r.status === 200 && r.body.data.rows.length === 2 && r.body.data.summary.approved === 2, 'round report aggregates');
r = await pm('GET', `/reports/round/${roundId}?format=csv`);
ok(r.status === 200 && typeof r.body === 'string' && r.body.startsWith('association,'), 'round CSV download');
r = await fac('GET', `/reports/association/${assocId}`);
ok(r.status === 200 && r.body.data.comparison.length === 2 && r.body.data.canvasPriorities.length > 0, 'association report');
const otherU = await user('fac2@test.org', 'facilitator');
const other = await login('fac2@test.org');
r = await other('GET', `/assessments/${aid}`);
ok(r.status === 403, 'unassigned facilitator cannot view assessment');
r = await other('GET', '/associations');
ok(r.status === 200 && r.body.data.length === 0, 'unassigned facilitator sees no associations');
r = await fac('PUT', '/diagnosis-rules/WOMEN_BELOW_THRESHOLD', { config: { metric: 'womenPct', op: 'lt', value: 30 } });
ok(r.status === 403, 'facilitator cannot edit rules');
r = await pm('PUT', '/diagnosis-rules/WOMEN_BELOW_THRESHOLD', { config: { metric: 'womenPct', op: 'lt', value: 30 } });
ok(r.status === 200 && r.body.data.version === 2, 'PM edits rule → version 2');
r = await pm('GET', '/diagnosis-rules');
ok(r.body.data.active.find(x => x.code === 'WOMEN_BELOW_THRESHOLD').version === 2 && r.body.data.history.filter(x => x.code === 'WOMEN_BELOW_THRESHOLD').length === 2, 'rule history kept');

// ── Evidence ──
const fd = new FormData();
fd.append('file', new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), 'minutes.pdf');
fd.append('entityType', 'lqor_response'); fd.append('entityId', `${aid}:8`);
const tokenRes = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'fac@test.org', password: 'Pass@1234' }) }).then(x => x.json());
let up = await fetch(`${BASE}/evidence`, { method: 'POST', headers: { Authorization: `Bearer ${tokenRes.token}` }, body: fd });
ok(up.status === 403, 'evidence cannot be added to approved assessment');
const fd2 = new FormData();
fd2.append('file', new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), 'minutes.pdf');
fd2.append('entityType', 'action_plan'); fd2.append('entityId', actionId);
up = await fetch(`${BASE}/evidence`, { method: 'POST', headers: { Authorization: `Bearer ${tokenRes.token}` }, body: fd2 });
const upj = await up.json();
ok(up.status === 201 && upj.data.fileId, 'evidence uploaded to action plan');
const dl = await fetch(`${BASE}/evidence/files/${upj.data.fileId}`, { headers: { Authorization: `Bearer ${tokenRes.token}` } });
ok(dl.status === 200 && (await dl.text()).startsWith('%PDF'), 'evidence download from database');

// ─── Bulk import ─────────────────────────────────────────────────────────────
const importRows = [
  { name: 'Import Coop A', state: 'Oyo', entryPathway: 'existing', cacStatus: 'Yes', isSeedProducer: 'yes', nascStatus: 'yes', nascYear: '2019' },
  { name: 'Import Coop B', state: 'Ogun', entryPathway: 'formation', cacStatus: 'Not yet registered' },
  { name: '', state: 'Oyo', entryPathway: 'existing', cacStatus: 'maybe' },
];
r = await pm('POST', '/associations/import', { rows: importRows, dryRun: true });
ok(r.status === 200 && r.body.data.valid === 2 && r.body.data.invalid === 1 && r.body.data.imported === 0, 'import dry run validates rows without writing');
r = await pm('POST', '/associations/import', { rows: importRows });
ok(r.status === 400 && r.body.data.imported === 0, 'import with an invalid row writes nothing');
r = await pm('POST', '/associations/import', { rows: importRows.slice(0, 2) });
ok(r.status === 201 && r.body.data.imported === 2, 'valid rows imported');
r = await pm('POST', '/associations/import', { rows: importRows.slice(0, 1) });
ok(r.status === 400 && r.body.data.rows[0].errors.some(e => e.includes('already exists')), 'duplicate association rejected on import');
r = await fac('POST', '/associations/import', { rows: importRows.slice(0, 1) });
ok(r.status === 403, 'facilitator cannot import associations');

// ─── Rule preview ────────────────────────────────────────────────────────────
r = await pm('POST', '/diagnosis-rules/WOMEN_BELOW_THRESHOLD/preview', { config: { metric: 'womenPct', op: 'lt', value: 101 } });
ok(r.status === 200 && r.body.data.total > 0 && r.body.data.proposedCount === r.body.data.total, 'rule preview: loosened threshold triggers for every association');
r = await pm('POST', '/diagnosis-rules/WOMEN_BELOW_THRESHOLD/preview', { config: { metric: 'womenPct', op: 'lt', value: 0 } });
ok(r.status === 200 && r.body.data.proposedCount === 0, 'rule preview: impossible threshold triggers for none');
r = await fac('POST', '/diagnosis-rules/WOMEN_BELOW_THRESHOLD/preview', { config: { metric: 'womenPct', op: 'lt', value: 10 } });
ok(r.status === 403, 'facilitator cannot preview rules');

// ─── Audit log ───────────────────────────────────────────────────────────────
r = await pm('GET', '/admin/audit-logs?entityType=lqor_assessment');
ok(r.status === 200 && r.body.meta.total > 0 && r.body.data.every(x => x.entityType === 'lqor_assessment'), 'audit log filtered by entity');
r = await fac('GET', '/admin/audit-logs');
ok(r.status === 403, 'facilitator cannot read the audit log');

// ─── Reminders ───────────────────────────────────────────────────────────────
const overdue = await prisma.actionPlan.findFirst({ where: { kind: { in: ['founding', 'improvement'] } } });
await prisma.actionPlan.update({ where: { id: overdue.id }, data: { status: 'in_progress', dueDate: new Date(Date.now() - 5 * 86400000), assignedToId: facU.id } });
r = await pm('POST', '/admin/reminders/run');
const remind1 = await prisma.notification.count({ where: { userId: facU.id, type: 'action_overdue', relatedId: overdue.id } });
ok(r.status === 200 && remind1 === 1, 'overdue action reminder created');
await pm('POST', '/admin/reminders/run');
const remind2 = await prisma.notification.count({ where: { userId: facU.id, type: 'action_overdue', relatedId: overdue.id } });
ok(remind2 === 1, 'reminder not repeated within the repeat window');

// ─── Login rate limiting ─────────────────────────────────────────────────────
let last;
for (let i = 0; i < 11; i++) last = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nobody@test.org', password: 'wrong' }) });
ok(last.status === 429, 'repeated failed logins are rate limited');

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASSED');
await prisma.$disconnect();
process.exit(failures ? 1 : 0);
