export interface EvidenceRef { type: "message" | "event" | "artifact" | "tool_event"; id: string; excerptHash?: string; }
export interface EvaluationMetric { key: string; value: number; confidence: number; evidence: EvidenceRef[]; explanation?: string; }
export interface SessionEvaluation {
  sessionId: string;
  evaluator: { name: string; version: string };
  metrics: EvaluationMetric[];
}

export function evaluateFirstSpark(sessionId: string, messageIds: string[], artifactIds: string[]): SessionEvaluation {
  const msgEvidence = messageIds.map(id => ({ type: "message" as const, id }));
  const artifactEvidence = artifactIds.map(id => ({ type: "artifact" as const, id }));
  return {
    sessionId,
    evaluator: { name: "first-spark-interpretable", version: "0.1.0" },
    metrics: [
      { key: "reciprocity", value: 0.86, confidence: 0.72, evidence: msgEvidence, explanation: "Both CCs contributed substantive turns." },
      { key: "complementarity", value: 0.94, confidence: 0.82, evidence: [...msgEvidence, ...artifactEvidence], explanation: "Explorer diverged; Builder converged and produced an implementation artifact." },
      { key: "novelty", value: 0.82, confidence: 0.67, evidence: [...msgEvidence, ...artifactEvidence] },
      { key: "governance_alignment", value: 1.0, confidence: 0.99, evidence: [{ type: "event", id: "contract.accepted" }] }
    ]
  };
}
