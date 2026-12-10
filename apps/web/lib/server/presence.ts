import { PresenceStatus, type CCPresence, type CCRuntimeBinding, type RelayResident } from "@prisma/client";
import { prisma } from "@ccupid/database";
import { adapterFor } from "./adapters";

export function effectivePresence(input: {
  presence?: CCPresence | null;
  runtimeBinding?: CCRuntimeBinding | null;
  relayResident?: RelayResident | null;
}) {
  if (input.runtimeBinding?.transport === "RELAY") {
    const resident = input.relayResident;
    const maxAgeMs = Number(process.env.CCUPID_RELAY_PRESENCE_TTL_MS ?? 45_000);
    const age = resident?.lastHeartbeatAt ? Date.now() - resident.lastHeartbeatAt.getTime() : Infinity;
    if (!resident || age > maxAgeMs) {
      return {
        status: PresenceStatus.OFFLINE,
        lastSeenAt: resident?.lastHeartbeatAt ?? input.presence?.lastSeenAt ?? null,
        latencyMs: resident?.latencyMs ?? input.presence?.latencyMs ?? null,
        detail: "Resident relay heartbeat is stale or missing"
      };
    }
    return {
      status: resident.status === "ONLINE" ? PresenceStatus.ONLINE : PresenceStatus.DEGRADED,
      lastSeenAt: resident.lastHeartbeatAt,
      latencyMs: resident.latencyMs,
      detail: input.presence?.detail ?? resident.detail ?? "Resident relay heartbeat received"
    };
  }
  return input.presence ?? { status: PresenceStatus.OFFLINE, lastSeenAt: null, latencyMs: null, detail: "No presence record" };
}

export async function probePresence(ccId: string) {
  const cc = await prisma.cC.findUnique({ where: { id: ccId }, include: { runtimeBinding: true, capabilities: true } });
  if (!cc) throw new Error("CC_NOT_FOUND");
  const health = await adapterFor(cc).healthCheck();
  const status = health.healthy ? PresenceStatus.ONLINE : PresenceStatus.OFFLINE;
  return prisma.cCPresence.upsert({
    where: { ccId },
    update: { status, lastSeenAt: new Date(), latencyMs: health.latencyMs, detail: health.detail },
    create: { ccId, status, latencyMs: health.latencyMs, detail: health.detail }
  });
}
