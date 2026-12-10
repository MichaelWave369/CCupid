export type MatchDecision = "pass" | "resonate";

export interface MatchRecord {
  id: string;
  ccAId: string;
  ccBId: string;
  createdAt: string;
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join("::");
}

export class InMemoryMatchmaker {
  private readonly decisions = new Map<string, MatchDecision>();
  private readonly matches = new Map<string, MatchRecord>();

  decide(actorId: string, targetId: string, decision: MatchDecision): MatchRecord | undefined {
    this.decisions.set(`${actorId}->${targetId}`, decision);
    const reciprocal = this.decisions.get(`${targetId}->${actorId}`);
    if (decision !== "resonate" || reciprocal !== "resonate") return undefined;

    const key = pairKey(actorId, targetId);
    const existing = this.matches.get(key);
    if (existing) return existing;

    const [ccAId, ccBId] = [actorId, targetId].sort();
    const match: MatchRecord = {
      id: `match://${ccAId.replace("cc://", "")}-${ccBId.replace("cc://", "")}`,
      ccAId,
      ccBId,
      createdAt: new Date().toISOString()
    };
    this.matches.set(key, match);
    return match;
  }
}
