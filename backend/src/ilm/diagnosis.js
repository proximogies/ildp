// Rule-based assessment → Canvas diagnosis and recommendation engine.
// Rules live in the ilm_diagnosis_rules table (configurable, versioned). This module only
// evaluates them against an approved assessment result.
import { ITEMS, DOMAINS, DOMAIN_MODULES, DOMAIN_THRESHOLD_PCT } from './instrument.js';

const OPS = {
  lt: (a, b) => a < b, lte: (a, b) => a <= b, gt: (a, b) => a > b, gte: (a, b) => a >= b,
  eq: (a, b) => a === b, is_true: a => a === true,
};

// Structural/combined metrics a rule may reference.
export function metricContext(result) {
  const s = result.structural;
  return {
    womenPct: s.women.representation.percent ?? 0,
    youthPct: s.youth.representation.percent ?? 0,
    pwdPct: s.pwd.representation.percent ?? 0,
    womenCount: s.women.representation.count,
    youthCount: s.youth.representation.count,
    womenExecCount: s.women.executive.count,
    youthExecCount: s.youth.executive.count,
    womenKeyCount: s.women.key.count,
    youthKeyCount: s.youth.key.count,
    womenTreasurerOnly: s.flags.womenTreasurerOnly,
    selectionInformal: s.flags.selectionInformal,
    dominantGroupPct: s.flags.dominantGroupPct ?? 0,
    structuralCategory: result.structuralCategory,
    womenPresentLowInfluence: s.women.representation.count > 0 && result.lacksInfluence,
    youthPresentLowInfluence: s.youth.representation.count > 0 && result.lacksInfluence,
  };
}

export const METRICS = [
  { key: 'womenPct', label: 'Women’s leadership representation (%)', type: 'number' },
  { key: 'youthPct', label: 'Youth leadership representation (%)', type: 'number' },
  { key: 'pwdPct', label: 'PWD leadership representation (%)', type: 'number' },
  { key: 'womenCount', label: 'Number of women leaders', type: 'number' },
  { key: 'youthCount', label: 'Number of youth leaders', type: 'number' },
  { key: 'womenExecCount', label: 'Women in executive (mid/top) positions', type: 'number' },
  { key: 'youthExecCount', label: 'Youth in executive (mid/top) positions', type: 'number' },
  { key: 'womenKeyCount', label: 'Women in key (top echelon) positions', type: 'number' },
  { key: 'youthKeyCount', label: 'Youth in key (top echelon) positions', type: 'number' },
  { key: 'womenTreasurerOnly', label: 'All women leaders hold treasurer roles', type: 'boolean' },
  { key: 'selectionInformal', label: 'Leadership not selected by election', type: 'boolean' },
  { key: 'dominantGroupPct', label: 'Share of positions held by the largest group (%)', type: 'number' },
  { key: 'structuralCategory', label: 'Table 8 structural result (absent/minor/moderate/key)', type: 'text' },
  { key: 'womenPresentLowInfluence', label: 'Women hold positions but low decision-making influence', type: 'boolean' },
  { key: 'youthPresentLowInfluence', label: 'Youth hold positions but low decision-making influence', type: 'boolean' },
];

// Evaluate one rule. Returns null or { sourceIndicator, evidence }.
export function evaluateRule(rule, { result, responses, evidenceByItem }) {
  const c = rule.config || {};
  const op = OPS[c.op];
  if (rule.triggerType === 'manual' || !op) return null;
  if (rule.triggerType === 'structural') {
    const value = metricContext(result)[c.metric];
    if (value === undefined || !op(value, c.value)) return null;
    const label = METRICS.find(m => m.key === c.metric)?.label ?? c.metric;
    return { sourceIndicator: `Structural: ${label}`, evidence: { metric: c.metric, value, threshold: c.value, op: c.op, structural: pickStructural(result, c.metric) } };
  }
  if (rule.triggerType === 'item') {
    const byNo = Object.fromEntries(responses.map(r => [r.indicatorNo, r]));
    const hits = (c.items || []).filter(no => byNo[no] && op(byNo[no].score, c.value));
    if (!hits.length) return null;
    return {
      sourceIndicator: hits.map(no => `LQoR indicator ${no}`).join(', '),
      evidence: {
        items: hits.map(no => ({ no, text: ITEMS.find(i => i.no === no)?.text, score: byNo[no].score, observation: byNo[no].observation || null, files: evidenceByItem?.[no] || [] })),
        threshold: c.value, op: c.op,
      },
    };
  }
  if (rule.triggerType === 'domain') {
    const d = result.score.domainScores.find(x => x.code === c.domain);
    if (!d || !op(d.percent, c.value ?? DOMAIN_THRESHOLD_PCT)) return null;
    return { sourceIndicator: `LQoR Domain ${d.code} (${DOMAINS.find(x => x.code === d.code).table})`, evidence: { domain: d, threshold: c.value, op: c.op } };
  }
  return null;
}

function pickStructural(result, metric) {
  const s = result.structural;
  if (metric.startsWith('women')) return { women: s.women, adultWomen: s.adultWomen };
  if (metric.startsWith('youth')) return { youth: s.youth };
  if (metric.startsWith('pwd')) return { pwd: s.pwd };
  return { totalPositions: s.totalPositions, counts: s.counts, flags: s.flags, category: result.structuralCategory };
}

// Default rule set seeded on first run. Thresholds are editable in Settings → Diagnosis rules.
const WOMEN_RECS = ['Leadership quota', 'Women only leadership development pathway', 'Leadership mentorship', 'Review of leadership selection procedures', 'Consideration of co chairmanship'];
const YOUTH_RECS = ['Youth reserved leadership positions', 'Youth leadership development', 'Youth mentorship', 'Succession pathway', 'Youth only CSP association where appropriate'];
const INFLUENCE_RECS = ['Review of decision making procedures', 'Equal voting rights', 'Committee representation', 'Co leadership arrangements', 'Rotation of leadership responsibilities'];

export const DEFAULT_RULES = [
  { code: 'WOMEN_ABSENT_EXEC', name: 'Women absent from executive positions', triggerType: 'structural', config: { metric: 'womenExecCount', op: 'eq', value: 0 }, finding: 'Women absent from executive positions', canvasModules: [1], recommendations: WOMEN_RECS },
  { code: 'WOMEN_TREASURER', name: 'Women concentrated in treasurer role', triggerType: 'structural', config: { metric: 'womenTreasurerOnly', op: 'is_true' }, finding: 'Women concentrated in treasurer role', canvasModules: [1], recommendations: ['Diversify leadership allocation'] },
  { code: 'YOUTH_ABSENT_EXEC', name: 'Youth absent from executive positions', triggerType: 'structural', config: { metric: 'youthExecCount', op: 'eq', value: 0 }, finding: 'Youth absent from executive positions', canvasModules: [2], recommendations: YOUTH_RECS },
  { code: 'WOMEN_BELOW_THRESHOLD', name: 'Women representation below threshold', triggerType: 'structural', config: { metric: 'womenPct', op: 'lt', value: 40 }, finding: 'Women representation below the predetermined threshold', canvasModules: [1, 2], recommendations: WOMEN_RECS },
  { code: 'YOUTH_LOW', name: 'Youth representation is low', triggerType: 'structural', config: { metric: 'youthPct', op: 'lt', value: 30 }, finding: 'Youth representation is low', canvasModules: [2, 9], recommendations: YOUTH_RECS },
  { code: 'WOMEN_LOW_INFLUENCE', name: 'Women hold positions but have low influence', triggerType: 'structural', config: { metric: 'womenPresentLowInfluence', op: 'is_true' }, finding: 'Women have limited decision making influence', canvasModules: [1], recommendations: INFLUENCE_RECS },
  { code: 'YOUTH_LOW_INFLUENCE', name: 'Youth hold positions but have low influence', triggerType: 'structural', config: { metric: 'youthPresentLowInfluence', op: 'is_true' }, finding: 'Youth have limited decision making influence', canvasModules: [1, 2], recommendations: INFLUENCE_RECS },
  { code: 'LEADERSHIP_DOMINATED', name: 'Leadership dominated by one group', triggerType: 'structural', config: { metric: 'dominantGroupPct', op: 'gte', value: 75 }, finding: 'Leadership dominated by one group', canvasModules: [1], recommendations: ['Rotation of leadership responsibilities', 'Consideration of co chairmanship', 'Reserved leadership positions'] },
  { code: 'SELECTION_INFORMAL', name: 'Leadership selection is informal', triggerType: 'structural', config: { metric: 'selectionInformal', op: 'is_true' }, finding: 'Leadership selection is informal', canvasModules: [1, 6], recommendations: ['Review of leadership selection procedures', 'Document selection procedure in governing rules'] },
  { code: 'STRUCTURAL_EXCLUSION', name: 'Structural exclusion (Table 8)', triggerType: 'structural', config: { metric: 'structuralCategory', op: 'eq', value: 'absent' }, finding: 'Structural exclusion exists: women/youth absent from leadership', canvasModules: [1, 2], recommendations: ['Address access to leadership, voice, and influence', ...WOMEN_RECS.slice(0, 1), ...YOUTH_RECS.slice(0, 1)] },
  { code: 'POSITIONAL_REPRESENTATION', name: 'Representation mainly positional (Table 8)', triggerType: 'structural', config: { metric: 'structuralCategory', op: 'eq', value: 'minor' }, finding: 'Representation is mainly positional: women and youth concentrated in minor roles', canvasModules: [1], recommendations: ['Increase meaningful responsibilities and decision making authority'] },
  { code: 'MEETINGS_CLASH', name: 'Meetings clash with care responsibilities', triggerType: 'item', config: { items: [1, 10], op: 'lte', value: 2 }, finding: 'Meetings clash with care responsibilities', canvasModules: [4], recommendations: ['Review meeting schedule', 'Record meeting determinants and who participates least'] },
  { code: 'LEADERSHIP_SKILLS', name: 'Women lack leadership skills', triggerType: 'item', config: { items: [19], op: 'lte', value: 2 }, finding: 'Women lack leadership skills', canvasModules: [3, 9], recommendations: ['Leadership training and exposure for women and youth leaders', 'Equitable selection for trainings and external opportunities'] },
  { code: 'LEADERSHIP_PATHWAYS', name: 'Youth lack leadership pathways', triggerType: 'item', config: { items: [17], op: 'lte', value: 2 }, finding: 'Youth lack leadership pathways', canvasModules: [9], recommendations: ['Establish mentorship programme', 'Succession pathway', 'Youth mentorship'] },
  { code: 'RESOURCE_ACCESS', name: 'Women lack access to association resources', triggerType: 'item', config: { items: [11], op: 'lte', value: 2 }, finding: 'Women lack access to association resources', canvasModules: [3], recommendations: ['Review resource allocation rules', 'Budget allocations for inclusion and diversity programs'] },
  { code: 'NO_FEEDBACK', name: 'No mechanism for member feedback', triggerType: 'item', config: { items: [18], op: 'lte', value: 2 }, finding: 'No mechanism for member feedback', canvasModules: [6], recommendations: ['Establish feedback and grievance redress mechanisms'] },
  { code: 'LOW_RESPECT', name: 'Limited respect during discussions', triggerType: 'item', config: { items: [3, 13], op: 'lte', value: 2 }, finding: 'Women and youth leaders are not respected or cannot speak freely in discussions', canvasModules: [5], recommendations: ['Agree norms for respect, voice, listening and disagreement'] },
  { code: 'NO_CONSTITUTION_PROVISIONS', name: 'No gender or youth provisions in constitution', triggerType: 'manual', config: {}, finding: 'No gender or youth provisions in constitution', canvasModules: [6], recommendations: ['Incorporate gender and youth provisions into the constitution'] },
  ...DOMAINS.map(d => ({
    code: `DOMAIN_${d.code}_LOW`, name: `Domain ${d.code} below threshold`, triggerType: 'domain',
    config: { domain: d.code, op: 'lte', value: DOMAIN_THRESHOLD_PCT },
    finding: `${d.title} below threshold`, canvasModules: DOMAIN_MODULES[d.code],
    recommendations: {
      A: ['Review participation and speaking arrangements in meetings', 'Encourage turn-taking and drawing out quieter members'],
      B: INFLUENCE_RECS,
      C: ['Align association plans with priorities raised by women and youth leaders', 'Review fairness of resource and benefit sharing'],
      D: ['Publicly recognize contributions of women and youth leaders', 'Agree inclusive conduct norms'],
      E: ['Establish mentorship programme', 'Provide constructive feedback routines', 'Peer learning among women and youth leaders'],
    }[d.code],
  })),
];
