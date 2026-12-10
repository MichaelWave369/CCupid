export interface RelationshipLiftResult {
  relationshipId: string;
  taskId: string;
  scores: { individualA: number; individualB: number; freshPair: number; persistentPair: number };
  rawRelationshipLift: number;
  historyLift: number;
}

export function relationshipLift(relationshipId: string, taskId: string, scores: RelationshipLiftResult["scores"]): RelationshipLiftResult {
  return {
    relationshipId,
    taskId,
    scores,
    rawRelationshipLift: scores.persistentPair - Math.max(scores.individualA, scores.individualB),
    historyLift: scores.persistentPair - scores.freshPair
  };
}
