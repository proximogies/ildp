// Unit tests for the GY-ILM scoring rules (Tables 5–9) and diagnosis rules. No database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateAssessment, structural, structuralCategory, lqorScore, computeResult, levelLabel, light } from '../../src/ilm/scoring.js';
import { evaluateRule, DEFAULT_RULES } from '../../src/ilm/diagnosis.js';
import { bandFor, ITEMS, MAX_SCORE } from '../../src/ilm/instrument.js';

const table1 = {
  associationName: 'Test Coop', associationType: 'Seed producers',
  adultFemaleMembers: 20, adultMaleMembers: 30, youthFemaleMembers: 10, youthMaleMembers: 15, femalePwdMembers: 1, malePwdMembers: 2,
  adultFemaleLeaders: 1, adultMaleLeaders: 3, youthFemaleLeaders: 0, youthMaleLeaders: 1,
  selectionMethod: 'election', youthAgeMin: 18, youthAgeMax: 35,
};
const positions = [
  { title: 'Chairman', sex: 'male', age: 55, keyDecisionRole: 4, isPwd: false },
  { title: 'Vice Chairman', sex: 'male', age: 48, keyDecisionRole: 3, isPwd: false },
  { title: 'Secretary', sex: 'male', age: 30, keyDecisionRole: 3, isPwd: false },
  { title: 'Treasurer', sex: 'female', age: 44, keyDecisionRole: 2, isPwd: false },
  { title: 'PRO', sex: 'male', age: 40, keyDecisionRole: 2, isPwd: true },
  { title: 'Women leader (vacant)', sex: null, age: null, keyDecisionRole: 1, isPwd: false },
];
const scores = (fn) => ITEMS.map(i => ({ indicatorNo: i.no, score: fn(i), observation: null }));

test('Table 6 bands use the document cut-offs', () => {
  assert.equal(MAX_SCORE, 100);
  assert.deepEqual([0, 25, 26, 50, 51, 75, 76, 100].map(s => bandFor(s).band), ['Weak', 'Weak', 'Moderate', 'Moderate', 'Good', 'Good', 'Excellent', 'Excellent']);
  assert.deepEqual([25, 26, 51, 76].map(s => bandFor(s).stage), ['Reach', 'Benefit', 'Empower', 'Transform']);
});

test('Table 5: domain score is the sum of its indicators and total is the sum of domains', () => {
  const s = lqorScore(scores(() => 3));
  assert.equal(s.total, 60);
  assert.deepEqual(s.domainScores.map(d => [d.code, d.score, d.maximum]), [['A', 15, 25], ['B', 12, 20], ['C', 9, 15], ['D', 12, 20], ['E', 12, 20]]);
  assert.equal(lqorScore(scores(() => 5)).total, 100);
  assert.equal(lqorScore(scores(() => 1)).total, 20);
});

test('validation passes a complete, consistent assessment', () => {
  const v = validateAssessment(table1, positions, scores(() => 3));
  assert.deepEqual(v.errors, []);
  assert.equal(v.completeness, 100);
});

test('validation flags inconsistent Table 1 / Table 2 totals and missing scores', () => {
  const v = validateAssessment({ ...table1, adultFemaleLeaders: 2 }, positions, scores(i => (i.no <= 18 ? 3 : null)));
  assert.ok(v.errors.some(e => e.startsWith('Inconsistent totals')));
  assert.ok(v.errors.some(e => e.includes('18 of 20 scored')));
});

test('validation rejects leaders exceeding members and zero membership', () => {
  assert.ok(validateAssessment({ ...table1, youthFemaleMembers: 0, youthFemaleLeaders: 1 }, positions, scores(() => 3)).errors.some(e => e.includes('exceed')));
  const zero = { ...table1, adultFemaleMembers: 0, adultMaleMembers: 0, youthFemaleMembers: 0, youthMaleMembers: 0 };
  assert.ok(validateAssessment(zero, positions, scores(() => 3)).errors.some(e => e.includes('cannot be zero')));
});

test('structural computation excludes absent positions and classifies youth as 18–35', () => {
  const s = structural(table1, positions);
  assert.equal(s.women.representation.count, 1);
  assert.equal(s.women.representation.denominator, 5);
  assert.equal(s.women.representation.percent, 20);
  assert.equal(s.youth.representation.count, 1);
  assert.equal(s.women.key.count, 0);
  assert.equal(s.pwd.representation.count, 1);
  assert.ok(s.flags.womenTreasurerOnly);
  assert.equal(s.flags.dominantGroupPct, 60); // adult men hold 3 of 5 occupied positions
});

test('Table 8 category comes from the highest level held by women or youth', () => {
  assert.equal(structuralCategory(structural(table1, positions)), 'moderate'); // youth secretary at level 3
  const noYouth = positions.map(p => (p.title === 'Secretary' ? { ...p, age: 50 } : p));
  assert.equal(structuralCategory(structural(table1, noYouth)), 'minor'); // woman treasurer at level 2
  const top = positions.map(p => (p.title === 'Chairman' ? { ...p, sex: 'female' } : p));
  assert.equal(structuralCategory(structural(table1, top)), 'key');
});

test('Table 9: women/youth present with Domain B ≤ 50% lack meaningful influence', () => {
  const low = computeResult(table1, positions, scores(i => (i.domain === 'B' ? 2 : 4)));
  assert.equal(low.lacksInfluence, true);
  const high = computeResult(table1, positions, scores(() => 4));
  assert.equal(high.lacksInfluence, false);
});

test('scorecard lights and influence labels', () => {
  assert.deepEqual([null, 80, 75, 60, 49].map(light), ['grey', 'green', 'green', 'amber', 'red']);
  assert.equal(typeof levelLabel(40), 'string');
});

test('default diagnosis rules trigger from structural, item and domain findings', () => {
  const responses = scores(i => (i.no === 1 || i.no === 10 ? 2 : i.domain === 'B' ? 2 : 4));
  const result = computeResult(table1, positions, responses);
  const fired = DEFAULT_RULES.filter(r => evaluateRule(r, { result, responses, evidenceByItem: {} })).map(r => r.code);
  for (const code of ['WOMEN_ABSENT_EXEC', 'WOMEN_TREASURER', 'WOMEN_BELOW_THRESHOLD', 'MEETINGS_CLASH', 'DOMAIN_B_LOW']) {
    assert.ok(fired.includes(code), `${code} should fire (fired: ${fired.join(', ')})`);
  }
  assert.ok(!fired.includes('LEADERSHIP_DOMINATED'), '60% is below the 75% threshold');
  assert.ok(!fired.includes('YOUTH_ABSENT_EXEC'), 'youth secretary holds an executive position');
  assert.ok(!fired.includes('NO_CONSTITUTION_PROVISIONS'), 'manual rules never fire automatically');
});

test('changing a rule threshold changes whether it fires', () => {
  const result = computeResult(table1, positions, scores(() => 4));
  const rule = DEFAULT_RULES.find(r => r.code === 'WOMEN_BELOW_THRESHOLD');
  assert.ok(evaluateRule(rule, { result, responses: [], evidenceByItem: {} }));
  assert.equal(evaluateRule({ ...rule, config: { ...rule.config, value: 10 } }, { result, responses: [], evidenceByItem: {} }), null);
});
