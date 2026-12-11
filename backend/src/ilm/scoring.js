// Pure scoring functions for the GY-ILM LQoR workflow. Nothing here touches the database,
// so every stored value can be recomputed and audited from the source records.
import {
  DOMAINS, ITEMS, MAX_SCORE, TABLE8, TABLE1, YOUTH_MIN_AGE, YOUTH_MAX_AGE,
  DOMAIN_THRESHOLD_PCT, bandFor, INSTRUMENT_VERSION,
} from './instrument.js';

const CATS = ['adultFemale', 'adultMale', 'youthFemale', 'youthMale'];
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);
const ratio = (count, denominator) => ({ count, denominator, percent: pct(count, denominator) });
const isInt = v => Number.isInteger(v) && v >= 0;

export const isYouth = age => age >= YOUTH_MIN_AGE && age <= YOUTH_MAX_AGE;
export const occupied = positions => positions.filter(p => p.keyDecisionRole > 1);
export function categoryOf(p) {
  return `${isYouth(p.age) ? 'youth' : 'adult'}${p.sex === 'female' ? 'Female' : 'Male'}`;
}

// ─── Table 1 / Table 2 validation ────────────────────────────────────────────
// Returns { errors (block submission), warnings (shown to reviewer), completeness }.
export function validateAssessment(a, positions, responses) {
  const errors = [];
  const warnings = [];
  const text = v => typeof v === 'string' && v.trim();

  if (!text(a.associationName)) errors.push('Table 1: enter the name of the association/cooperative.');
  if (!text(a.associationType)) errors.push('Table 1: enter the type of association/cooperative.');
  const memberKeys = TABLE1.members.map(f => f.key);
  const leaderKeys = TABLE1.leaders.map(f => f.key);
  if (!memberKeys.every(k => isInt(a[k]))) errors.push('Table 1: enter all four membership counts (1–4).');
  if (!TABLE1.pwd.every(f => isInt(a[f.key]))) errors.push('Table 1: enter Female PWD and Male PWD counts (enter 0 if none).');
  if (!leaderKeys.every(k => isInt(a[k]))) errors.push('Table 1: enter all four leadership counts (i–iv).');
  if (!['election', 'appointment', 'others'].includes(a.selectionMethod)) errors.push('Table 1: select the leadership selection method.');
  if (a.selectionMethod === 'others' && !text(a.selectionMethodOther)) errors.push('Table 1: describe the "Others" leadership selection method.');
  if (!isInt(a.youthAgeMin) || !isInt(a.youthAgeMax) || a.youthAgeMin > a.youthAgeMax) errors.push('Table 1: enter the youth age range used by the association.');

  const totalMembers = memberKeys.reduce((s, k) => s + (a[k] || 0), 0);
  const totalLeaders = leaderKeys.reduce((s, k) => s + (a[k] || 0), 0);
  if (memberKeys.every(k => isInt(a[k])) && totalMembers === 0) errors.push('Table 1: total number of members cannot be zero.');
  if (memberKeys.every(k => isInt(a[k])) && leaderKeys.every(k => isInt(a[k]))) {
    CATS.forEach((c, i) => {
      if (a[leaderKeys[i]] > a[memberKeys[i]]) errors.push(`Table 1: ${TABLE1.leaders[i].label.replace(/^\w+\.\s*/, '')} exceed the corresponding membership count.`);
    });
    if (totalLeaders === 0) errors.push('Table 1: total leadership positions cannot be zero. Use the formation pathway if leadership is not yet established.');
  }
  if (isInt(a.femalePwdMembers) && a.femalePwdMembers > (a.adultFemaleMembers || 0) + (a.youthFemaleMembers || 0)) errors.push('Table 1: Female PWD cannot exceed total female members.');
  if (isInt(a.malePwdMembers) && a.malePwdMembers > (a.adultMaleMembers || 0) + (a.youthMaleMembers || 0)) errors.push('Table 1: Male PWD cannot exceed total male members.');
  if (isInt(a.youthAgeMin) && isInt(a.youthAgeMax) && (a.youthAgeMin !== YOUTH_MIN_AGE || a.youthAgeMax !== YOUTH_MAX_AGE)) {
    warnings.push(`The association defines youth as ${a.youthAgeMin}–${a.youthAgeMax}; the tool classifies youth as ${YOUTH_MIN_AGE}–${YOUTH_MAX_AGE} years.`);
  }

  // Table 2
  if (!positions.length) errors.push('Table 2: add the leadership positions to the register.');
  positions.forEach((p, i) => {
    const row = `Table 2 row ${i + 1}${p.title ? ` (${p.title})` : ''}`;
    if (!text(p.title)) errors.push(`${row}: enter the leadership position.`);
    if (![1, 2, 3, 4].includes(p.keyDecisionRole)) errors.push(`${row}: select the key decision role (1–4).`);
    if (p.keyDecisionRole > 1) {
      if (!['female', 'male'].includes(p.sex)) errors.push(`${row}: select sex.`);
      if (!Number.isInteger(p.age) || p.age < YOUTH_MIN_AGE || p.age > 120) errors.push(`${row}: enter an age of ${YOUTH_MIN_AGE} or above.`);
    }
  });
  const reg = registerCounts(positions);
  if (positions.length && leaderKeys.every(k => isInt(a[k])) && !errors.some(e => e.startsWith('Table 2 row'))) {
    CATS.forEach((c, i) => {
      if (reg[c] !== a[leaderKeys[i]]) {
        errors.push(`Inconsistent totals: Table 1 reports ${a[leaderKeys[i]]} ${TABLE1.leaders[i].label.replace(/^\w+\.\s*/, '').toLowerCase()} but the Table 2 register lists ${reg[c]}. Correct before submission.`);
      }
    });
  }

  // Tables 4A–4E
  const byNo = Object.fromEntries(responses.map(r => [r.indicatorNo, r]));
  const scored = ITEMS.filter(i => [1, 2, 3, 4, 5].includes(byNo[i.no]?.score)).length;
  if (scored < ITEMS.length) errors.push(`Tables 4A–4E: score all ${ITEMS.length} indicators (${scored} of ${ITEMS.length} scored).`);

  // Completeness: Table 1 fields + Table 2 presence + 20 scores
  const t1Fields = [a.associationName, a.associationType, ...memberKeys.map(k => a[k]), ...TABLE1.pwd.map(f => a[f.key]), ...leaderKeys.map(k => a[k]), a.selectionMethod, a.youthAgeMin, a.youthAgeMax];
  const t1Done = t1Fields.filter(v => (typeof v === 'string' ? v.trim() : v !== null && v !== undefined)).length;
  const t2Done = positions.length ? 1 : 0;
  const completeness = Math.round(((t1Done + t2Done * 3 + scored) / (t1Fields.length + 3 + ITEMS.length)) * 100);

  return { errors, warnings, completeness, scored };
}

export function registerCounts(positions) {
  const counts = Object.fromEntries(CATS.map(c => [c, 0]));
  for (const p of occupied(positions)) if (['female', 'male'].includes(p.sex) && Number.isInteger(p.age)) counts[categoryOf(p)]++;
  return counts;
}

// ─── Structural computation guide (from the Leadership Position Register) ────
export function structural(a, positions) {
  const occ = occupied(positions).filter(p => ['female', 'male'].includes(p.sex) && Number.isInteger(p.age));
  const total = occ.length;
  const key = occ.filter(p => p.keyDecisionRole === 4);
  const exec = occ.filter(p => p.keyDecisionRole >= 3);
  const is = {
    women: p => p.sex === 'female',
    adultWomen: p => p.sex === 'female' && !isYouth(p.age),
    youth: p => isYouth(p.age),
    pwd: p => !!p.isPwd,
    womenOrYouth: p => p.sex === 'female' || isYouth(p.age),
    adultMen: p => p.sex === 'male' && !isYouth(p.age),
  };
  const members = {
    total: CATS.reduce((s, c) => s + (a[`${c}Members`] || 0), 0),
    women: (a.adultFemaleMembers || 0) + (a.youthFemaleMembers || 0),
    youth: (a.youthFemaleMembers || 0) + (a.youthMaleMembers || 0),
    adultWomen: a.adultFemaleMembers || 0,
    pwd: (a.femalePwdMembers || 0) + (a.malePwdMembers || 0),
  };
  const counts = registerCounts(positions);
  const group = name => {
    const held = occ.filter(is[name]);
    const highest = held.length ? Math.max(...held.map(p => p.keyDecisionRole)) : 1;
    return {
      representation: ratio(held.length, total),
      key: ratio(key.filter(is[name]).length, key.length),
      executive: ratio(exec.filter(is[name]).length, exec.length),
      membershipShare: ratio(members[name] ?? 0, members.total),
      highestLevel: highest,
    };
  };
  const hierarchy = [4, 3, 2].map(level => {
    const at = occ.filter(p => p.keyDecisionRole === level);
    return {
      level, total: at.length,
      ...Object.fromEntries(CATS.map(c => [c, at.filter(p => categoryOf(p) === c).length])),
      pwd: at.filter(p => p.isPwd).length,
      positions: at.map(p => ({ title: p.title, sex: p.sex, age: p.age, youth: isYouth(p.age), pwd: !!p.isPwd })),
    };
  });
  const womenTitles = occ.filter(is.women).map(p => p.title.toLowerCase());
  const shares = CATS.map(c => counts[c]);
  return {
    totalPositions: total,
    keyPositions: key.length,
    executivePositions: exec.length,
    counts,
    members,
    women: group('women'),
    adultWomen: group('adultWomen'),
    youth: group('youth'),
    pwd: group('pwd'),
    womenOrYouth: group('womenOrYouth'),
    adultMen: group('adultMen'),
    hierarchy,
    flags: {
      womenTreasurerOnly: womenTitles.length > 0 && womenTitles.every(t => t.includes('treasurer')),
      selectionInformal: a.selectionMethod !== 'election',
      dominantGroupPct: total ? pct(Math.max(...shares), total) : null,
      dominantGroup: total ? CATS[shares.indexOf(Math.max(...shares))] : null,
    },
  };
}

// Combined structural category used by Table 8 (women and youth together).
export function structuralCategory(s) {
  const h = s.womenOrYouth.representation.count ? s.womenOrYouth.highestLevel : 1;
  return { 1: 'absent', 2: 'minor', 3: 'moderate', 4: 'key' }[h];
}

// ─── Tables 5–6: LQoR score ──────────────────────────────────────────────────
// Table 5 defines 20 indicators worth 5 points each (max 100). Each indicator has a single
// question (weight 1), so indicator score = question score, domain score = sum of its
// indicator scores, and the overall score = sum of the five domain scores (0–100 scale
// used by the Table 6 bands).
export function lqorScore(responses) {
  const byNo = Object.fromEntries(responses.map(r => [r.indicatorNo, r.score]));
  const domainScores = DOMAINS.map(d => {
    const score = d.items.reduce((s, i) => s + (byNo[i.no] || 0), 0);
    const maximum = d.items.length * 5;
    return { code: d.code, title: d.title, score, maximum, percent: pct(score, maximum) };
  });
  const total = domainScores.reduce((s, d) => s + d.score, 0);
  const band = bandFor(total);
  return { total, maximum: MAX_SCORE, percent: pct(total, MAX_SCORE), band: band.band, stage: band.stage, domainScores,
    itemScores: ITEMS.map(i => ({ no: i.no, domain: i.domain, score: byNo[i.no] ?? null })) };
}

// ─── Table 8 ─────────────────────────────────────────────────────────────────
export function combinedInterpretation(category, lqorBand) {
  const row = TABLE8.find(r => r.category === category);
  const matches = row.bands.includes(lqorBand);
  return {
    category, structural: row.structural, expectedLqor: row.lqor, lqorBand, matchesExpected: matches,
    interpretation: row.interpretation,
    note: matches ? null : `The LQoR band (${lqorBand}) differs from the band Table 8 pairs with this structural result (${row.lqor}). The structural interpretation is shown; reviewer judgement is advised.`,
  };
}

// ─── Inclusive Leadership Profile & dashboard lights ─────────────────────────
// The handover gives an illustrative profile (Reach/Benefit/Empower/Transform % for women
// and youth) without a formula. This platform derives it as follows:
//   Reach     = group's share of leadership ÷ group's share of membership (parity, capped 100)
//   Benefit   = Domain C (Group Priorities & Fairness) %
//   Empower   = mean of Domains A, B, D %
//   Transform = mean of (group's share of top-echelon positions ÷ membership share) and Domain E %
// LQoR items describe "women and youth leaders" jointly, so the domain components are shared.
const parity = (share, memberShare) => (share == null || !memberShare ? null : Math.min(100, Math.round((share / memberShare) * 100)));
const mean = vals => { const v = vals.filter(x => x != null); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null; };

export function inclusionProfile(s, score) {
  const d = Object.fromEntries(score.domainScores.map(x => [x.code, x.percent]));
  const profileFor = g => {
    const reach = parity(s[g].representation.percent, s[g].membershipShare.percent);
    const keyParity = s.keyPositions ? parity(s[g].key.percent, s[g].membershipShare.percent) : 0;
    return {
      Reach: reach,
      Benefit: d.C,
      Empower: mean([d.A, d.B, d.D]),
      Transform: mean([keyParity, d.E]),
    };
  };
  const women = profileFor('women');
  const youth = profileFor('youth');
  const stages = ['Reach', 'Benefit', 'Empower', 'Transform'];
  const avg = stages.map(st => ({ stage: st, value: mean([women[st], youth[st]]) }));
  const lowest = avg.filter(x => x.value != null).sort((x, y) => x.value - y.value || stages.indexOf(y.stage) - stages.indexOf(x.stage))[0];
  return { women, youth, primaryPriority: lowest?.stage ?? null,
    method: 'Reach = leadership share ÷ membership share; Benefit = Domain C; Empower = mean(A, B, D); Transform = mean(top-echelon share ÷ membership share, Domain E).' };
}

export const light = v => (v == null ? 'grey' : v >= 75 ? 'green' : v >= 50 ? 'amber' : 'red');

export function scorecardLights(s, score) {
  const d = Object.fromEntries(score.domainScores.map(x => [x.code, x.percent]));
  const row = (g, measured) => {
    const representation = parity(s[g].representation.percent, s[g].membershipShare.percent);
    const leadership = s.keyPositions ? parity(s[g].key.percent, s[g].membershipShare.percent) : null;
    const participation = measured ? d.A : null;
    const influence = measured ? d.B : null;
    return Object.fromEntries(Object.entries({ representation, participation, influence, leadership })
      .map(([k, v]) => [k, { value: v, light: light(v) }]));
  };
  return { overallInclusion: score.percent, women: row('women', true), youth: row('youth', true), pwd: row('pwd', false) };
}

// ─── Full result (stored on approval) ────────────────────────────────────────
export function computeResult(a, positions, responses) {
  const s = structural(a, positions);
  const score = lqorScore(responses);
  const category = structuralCategory(s);
  const combined = combinedInterpretation(category, score.band);
  const domainB = score.domainScores.find(x => x.code === 'B');
  const present = s.womenOrYouth.representation.count > 0;
  const lacksInfluence = present && domainB.percent <= DOMAIN_THRESHOLD_PCT;
  const weakest = [...score.domainScores].sort((x, y) => x.percent - y.percent)[0];
  const table9 = {
    totalScore: { value: score.total, percent: score.percent },
    rbetStage: score.stage,
    adultWomenShare: s.adultWomen.representation,
    youthShare: s.youth.representation,
    adultWomenKey: s.adultWomen.key,
    youthKey: s.youth.key,
    lacksMeaningfulInfluence: lacksInfluence,
    lacksInfluenceBasis: present ? `Domain B (Capacity to Influence Decision-Making) = ${domainB.score}/${domainB.maximum} (${domainB.percent}%)` : 'No women or youth in leadership',
    mainImprovementArea: `${weakest.code}. ${weakest.title}`,
  };
  const profile = inclusionProfile(s, score);
  return {
    instrumentVersion: INSTRUMENT_VERSION,
    score, structural: s, structuralCategory: category, combined, table9, profile,
    scorecard: scorecardLights(s, score), lacksInfluence, mainImprovementArea: table9.mainImprovementArea,
  };
}

// Influence level label used in reassessment comparisons.
export function levelLabel(percent) {
  if (percent == null) return null;
  return percent <= 25 ? 'Low' : percent <= 50 ? 'Moderate' : percent <= 75 ? 'Good' : 'High';
}
