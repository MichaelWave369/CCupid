import { authenticateRequest } from "@ccupid/identity";
import { leaseNextRelayJob } from "@ccupid/relay";
import { fail, ok } from "../../../../../lib/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const cc = await authenticateRequest(request);
    if (cc.runtimeBinding?.transport !== "RELAY") throw new Error("RELAY_BINDING_REQUIRED");
    const resident = cc.relayResident;
    const maxAgeMs = Number(process.env.CCUPID_RELAY_PRESENCE_TTL_MS ?? 45_000);
    const heartbeatAge = resident?.lastHeartbeatAt ? Date.now() - resident.lastHeartbeatAt.getTime() : Infinity;
    if (!resident || resident.status !== "ONLINE" || heartbeatAge > maxAgeMs) throw new Error("RELAY_HEARTBEAT_REQUIRED");
    const lease = await leaseNextRelayJob(cc.id, Number(process.env.CCUPID_RELAY_LEASE_SECONDS ?? 45));
    if (!lease) return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
    return ok({ protocol: "RRP-0.1", ...lease });
  } catch (error) { return fail(error); }
}
