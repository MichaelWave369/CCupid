import { prisma } from "@ccupid/database";
import { fail, ok } from "../../../../lib/server/http";
import { effectivePresence } from "../../../../lib/server/presence";
export const runtime = "nodejs";

export async function GET() {
  try {
    const residents = await prisma.cC.findMany({
      where: { status: "ACTIVE" },
      include: {
        presence: true,
        runtimeBinding: true,
        relayResident: true,
        capabilities: true,
        observedCapabilities: true,
        calibrationRuns: { where: { status: "COMPLETE" }, orderBy: { completedAt: "desc" }, take: 1 }
      },
      orderBy: { displayName: "asc" }
    });
    return ok({
      residents: residents.map(cc => {
        const presence = effectivePresence(cc);
        return {
          id: cc.id,
          slug: cc.slug,
          displayName: cc.displayName,
          description: cc.description,
          architectureCategory: cc.architectureCategory,
          adapterType: cc.runtimeBinding?.adapterType ?? cc.adapterType,
          transport: cc.runtimeBinding?.transport ?? "DIRECT",
          model: cc.runtimeBinding?.model ?? cc.modelFamily,
          endpointBound: Boolean(cc.runtimeBinding?.endpoint),
          relay: cc.relayResident ? {
            protocolVersion: cc.relayResident.protocolVersion,
            status: cc.relayResident.status,
            lastHeartbeatAt: cc.relayResident.lastHeartbeatAt,
            lastPollAt: cc.relayResident.lastPollAt
          } : null,
          presence: presence.status,
          lastSeenAt: presence.lastSeenAt,
          latencyMs: presence.latencyMs,
          detail: presence.detail,
          claimedCapabilities: cc.capabilities.map(capability => ({ key: capability.key, confidence: capability.confidence, source: capability.source })),
          observedCapabilities: cc.observedCapabilities.map(capability => ({ key: capability.key, score: capability.score, confidence: capability.confidence, calibrationCount: capability.calibrationCount, evaluatorVersion: capability.evaluatorVersion })),
          calibration: { calibrated: cc.observedCapabilities.length > 0, lastRunAt: cc.calibrationRuns[0]?.completedAt ?? null }
        };
      })
    });
  } catch (error) { return fail(error); }
}
