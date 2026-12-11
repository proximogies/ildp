import { evaluateRule } from './diagnosis.js';

// Active rules: the highest active version of each rule code.
export async function activeRules(tx) {
  const rules = await tx.diagnosisRule.findMany({ where: { isActive: true }, orderBy: { version: 'desc' } });
  const seen = new Set();
  return rules.filter(r => (seen.has(r.code) ? false : seen.add(r.code)));
}

// Runs the configured rule set against an approved assessment and stores one Diagnosis per
// triggered rule, retaining source indicator, round, evidence, Canvas modules and status.
export async function runDiagnosis(tx, { assessment, responses, result, evidenceByItem, userId }) {
  const rules = await activeRules(tx);
  const created = [];
  for (const rule of rules) {
    const hit = evaluateRule(rule, { result, responses, evidenceByItem });
    if (!hit) continue;
    const d = await tx.diagnosis.create({
      data: {
        associationId: assessment.associationId, assessmentId: assessment.id, roundId: assessment.roundId,
        ruleId: rule.id, ruleCode: rule.code, ruleVersion: rule.version, source: 'rule',
        sourceIndicator: hit.sourceIndicator, finding: rule.finding, canvasModules: rule.canvasModules,
        evidence: hit.evidence, createdById: userId,
        recommendations: { create: rule.recommendations.map(text => ({ text, ruleVersion: rule.version })) },
      },
    });
    created.push(d);
  }
  return created;
}
