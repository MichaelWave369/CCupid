export type RelationshipState = "matched" | "exploratory" | "established" | "specialized" | "persistent" | "degraded" | "paused" | "terminated";

const allowed: Record<RelationshipState, RelationshipState[]> = {
  matched: ["exploratory", "terminated"],
  exploratory: ["established", "degraded", "paused", "terminated"],
  established: ["specialized", "degraded", "paused", "terminated"],
  specialized: ["persistent", "degraded", "paused", "terminated"],
  persistent: ["degraded", "paused", "terminated"],
  degraded: ["exploratory", "established", "paused", "terminated"],
  paused: ["exploratory", "established", "specialized", "persistent", "terminated"],
  terminated: []
};

export function transitionRelationship(from: RelationshipState, to: RelationshipState): RelationshipState {
  if (!allowed[from].includes(to)) throw new Error("INVALID_RELATIONSHIP_TRANSITION");
  return to;
}
