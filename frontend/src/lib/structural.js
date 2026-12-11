// Live preview of the structural computation guide while Table 1 / Table 2 are being filled.
// The authoritative calculation runs on the server at approval (backend/src/ilm/scoring.js).
const YOUTH_MIN = 18;
const YOUTH_MAX = 35;
export const isYouth = age => age >= YOUTH_MIN && age <= YOUTH_MAX;
const CATS = ['adultFemale', 'adultMale', 'youthFemale', 'youthMale'];
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);

export function previewStructure(t1, positions) {
  const occ = positions.filter(p => Number(p.keyDecisionRole) > 1 && ['female', 'male'].includes(p.sex) && Number.isInteger(Number(p.age)) && p.age !== '' && p.age != null)
    .map(p => ({ ...p, age: Number(p.age), keyDecisionRole: Number(p.keyDecisionRole) }));
  const cat = p => `${isYouth(p.age) ? 'youth' : 'adult'}${p.sex === 'female' ? 'Female' : 'Male'}`;
  const counts = Object.fromEntries(CATS.map(c => [c, occ.filter(p => cat(p) === c).length]));
  const total = occ.length;
  const key = occ.filter(p => p.keyDecisionRole === 4);
  const women = counts.adultFemale + counts.youthFemale;
  const youth = counts.youthFemale + counts.youthMale;
  const n = v => (v === '' || v == null ? null : Number(v));
  const t1Leaders = { adultFemale: n(t1.adultFemaleLeaders), adultMale: n(t1.adultMaleLeaders), youthFemale: n(t1.youthFemaleLeaders), youthMale: n(t1.youthMaleLeaders) };
  const t1Members = CATS.reduce((s, c) => s + (n(t1[`${c}Members`]) || 0), 0);
  const t1LeaderTotal = CATS.reduce((s, c) => s + (t1Leaders[c] || 0), 0);
  const mismatches = CATS.filter(c => t1Leaders[c] != null && t1Leaders[c] !== counts[c]);
  return {
    counts, total, keyTotal: key.length, t1Members, t1LeaderTotal, mismatches,
    women: { count: women, denominator: total, percent: pct(women, total) },
    youth: { count: youth, denominator: total, percent: pct(youth, total) },
    womenKey: key.filter(p => p.sex === 'female').length,
    youthKey: key.filter(p => isYouth(p.age)).length,
    hierarchy: [4, 3, 2].map(level => ({ level, ...Object.fromEntries(CATS.map(c => [c, occ.filter(p => p.keyDecisionRole === level && cat(p) === c).length])), total: occ.filter(p => p.keyDecisionRole === level).length })),
  };
}
