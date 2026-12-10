import { prisma } from "@ccupid/database";
import { fail, ok } from "../../../../lib/server/http";
import { effectivePresence } from "../../../../lib/server/presence";
import { capabilityGroundedPairPrediction } from "../../../../lib/server/capability-score";
export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const actorSlug = new URL(request.url).searchParams.get("actor") ?? "explorer";
    const actor = await prisma.cC.findUnique({
      where: { slug: actorSlug },
      include: { presence: true, observedCapabilities: true }
    });
    if (!actor) throw new Error("CC_NOT_FOUND");
    const candidates = await prisma.cC.findMany({
      where: { status: "ACTIVE", id: { not: actor.id } },
      include: {
        capabilities: true,
        observedCapabilities: true,
        interests: true,
        presence: true,
        runtimeBinding: true,
        relayResident: true,
        calibrationRuns: { where: { status: "COMPLETE" }, orderBy: { completedAt: "desc" }, take: 1 }
      },
      orderBy: { displayName: "asc" }
    });

    const ranked = candidates.map(candidate => {
      const presence = effectivePresence(candidate);
      const prediction = capabilityGroundedPairPrediction({
        actorObserved: actor.observedCapabilities,
        candidateObserved: candidate.observedCapabilities,
        candidateOnline: presence.status === "ONLINE"
      });
      return { candidate, presence, prediction };
    }).sort((a, b) => b.prediction.overall - a.prediction.overall);

    return ok({
      actor: {
        id: actor.id,
        slug: actor.slug,
        displayName: actor.displayName,
        presence: actor.presence?.status ?? "OFFLINE",
        observedCapabilities: actor.observedCapabilities
      },
      candidates: ranked.map(({ candidate, presence, prediction }) => ({
        id: candidate.id,
        slug: candidate.slug,
        name: candidate.displayName,
        role: candidate.description ?? candidate.architectureCategory,
        adapterType: candidate.runtimeBinding?.adapterType ?? candidate.adapterType,
        model: candidate.runtimeBinding?.model ?? candidate.modelFamily,
        presence: presence.status,
        lastSeenAt: presence.lastSeenAt,
        claimedCapabilities: candidate.capabilities.map(item => ({ key: item.key, confidence: item.confidence, source: item.source })),
        observedCapabilities: candidate.observedCapabilities.map(item => ({ key: item.key, score: item.score, confidence: item.confidence, calibrationCount: item.calibrationCount, evaluatorVersion: item.evaluatorVersion })),
        interests: candidate.interests.map(item => item.key),
        calibration: { calibrated: candidate.observedCapabilities.length > 0, lastRunAt: candidate.calibrationRuns[0]?.completedAt ?? null },
        predicted: prediction.overall,
        predictionBasis: prediction.basis,
        evidenceCoverage: prediction.evidenceCoverage,
        evidenceConfidence: prediction.evidenceConfidence,
        complementarity: prediction.complementarity,
        claimSeparation: "Claimed capabilities are displayed but are not inputs to this v0.6 prediction."
      }))
    });
  } catch (error) { return fail(error); }
}
