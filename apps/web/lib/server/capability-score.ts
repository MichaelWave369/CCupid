export type ObservedCapabilityLike = { key: string; score: number; confidence: number };

function observedStrength(rows: ObservedCapabilityLike[]) {
  if (!rows.length) return { score: 0.5, confidence: 0 };
  const totalWeight = rows.reduce((sum, row) => sum + row.confidence, 0) || 1;
  return {
    score: rows.reduce((sum, row) => sum + row.score * row.confidence, 0) / totalWeight,
    confidence: Math.min(1, totalWeight / rows.length)
  };
}

export function capabilityGroundedPairPrediction(input: {
  actorObserved: ObservedCapabilityLike[];
  candidateObserved: ObservedCapabilityLike[];
  candidateOnline: boolean;
}) {
  const a = observedStrength(input.actorObserved);
  const b = observedStrength(input.candidateObserved);
  const actorKeys = new Set(input.actorObserved.map(row => row.key));
  const candidateKeys = new Set(input.candidateObserved.map(row => row.key));
  const union = new Set([...actorKeys, ...candidateKeys]);
  const overlap = [...actorKeys].filter(key => candidateKeys.has(key)).length;
  const complementarity = union.size ? 1 - overlap / union.size : 0.5;
  const evidenceCoverage = Math.min(1, (input.actorObserved.length + input.candidateObserved.length) / 10);
  const observedStrengthMean = (a.score + b.score) / 2;
  const evidenceConfidence = (a.confidence + b.confidence) / 2;
  const score = 0.48
    + 0.20 * observedStrengthMean
    + 0.12 * complementarity
    + 0.10 * evidenceCoverage
    + 0.05 * evidenceConfidence
    + (input.candidateOnline ? 0.05 : 0);
  return {
    overall: Math.round(Math.max(0.05, Math.min(0.95, score)) * 100),
    complementarity: Number(complementarity.toFixed(4)),
    evidenceCoverage: Number(evidenceCoverage.toFixed(4)),
    evidenceConfidence: Number(evidenceConfidence.toFixed(4)),
    basis: evidenceCoverage > 0 ? "observed-calibration" : "exploration-prior"
  } as const;
}
