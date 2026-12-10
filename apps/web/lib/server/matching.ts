import { MatchDecision, RelationshipKind } from "@prisma/client";
import { prisma } from "@ccupid/database";
import { appendLedger } from "./ledger";
import { effectivePresence } from "./presence";
import { capabilityGroundedPairPrediction } from "./capability-score";

export async function recordDecision(actorSlug: string, targetSlug: string, decision: "PASS" | "RESONATE") {
  const [actor, target] = await Promise.all([
    prisma.cC.findUnique({ where: { slug: actorSlug }, include: { observedCapabilities: true, presence: true, relayResident: true } }),
    prisma.cC.findUnique({ where: { slug: targetSlug }, include: { observedCapabilities: true, presence: true, relayResident: true } })
  ]);
  if (!actor || !target) throw new Error("CC_NOT_FOUND");
  await prisma.matchSignal.upsert({
    where: { actorId_targetId: { actorId: actor.id, targetId: target.id } },
    update: { decision: MatchDecision[decision] },
    create: { actorId: actor.id, targetId: target.id, decision: MatchDecision[decision] }
  });
  if (decision !== "RESONATE") return { matched: false };
  const reciprocal = await prisma.matchSignal.findUnique({ where: { actorId_targetId: { actorId: target.id, targetId: actor.id } } });
  if (reciprocal?.decision !== MatchDecision.RESONATE) return { matched: false, pending: true };

  const [ccAId, ccBId] = [actor.id, target.id].sort();
  let match = await prisma.match.findUnique({ where: { ccAId_ccBId: { ccAId, ccBId } }, include: { relationship: true } });
  if (!match) match = await prisma.match.create({ data: { ccAId, ccBId }, include: { relationship: true } });
  let relationship = match.relationship;
  if (!relationship) {
    const slug = [actor.slug, target.slug].sort().join("-");
    const prediction = capabilityGroundedPairPrediction({
      actorObserved: actor.observedCapabilities,
      candidateObserved: target.observedCapabilities,
      candidateOnline: effectivePresence(target).status === "ONLINE"
    });
    relationship = await prisma.relationship.create({
      data: {
        slug, matchId: match.id,
        members: { create: [{ ccId: actor.id }, { ccId: target.id }] },
        kinds: { create: [{ kind: RelationshipKind.BUILD_PARTNER }, { kind: RelationshipKind.THOUGHT_PARTNER }] },
        predictions: { create: {
          dimensions: {
            complementarity: prediction.complementarity,
            evidenceCoverage: prediction.evidenceCoverage,
            evidenceConfidence: prediction.evidenceConfidence,
            basis: prediction.basis
          },
          overall: prediction.overall / 100,
          modelName: "capability-grounded-matchmaker",
          modelVersion: "0.6.0"
        } }
      }
    });
    await appendLedger({ relationshipId: relationship.id, eventType: "match.created", actorId: actor.id, subjectId: match.id, payload: { ccAId, ccBId, predictionBasis: prediction.basis } });
    await appendLedger({ relationshipId: relationship.id, eventType: "relationship.created", payload: { slug } });
  }
  return { matched: true, matchId: match.id, relationshipId: relationship.id, relationshipSlug: relationship.slug };
}
