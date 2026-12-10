import { authenticateRequest } from "@ccupid/identity";
import { upsertRelayHeartbeat } from "@ccupid/relay";
import { fail, ok } from "../../../../../lib/server/http";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const cc = await authenticateRequest(request);
    const binding = cc.runtimeBinding;
    if (binding?.transport !== "RELAY") throw new Error("RELAY_BINDING_REQUIRED");
    const body = await request.json() as {
      residentId?: string; machineLabel?: string; adapterType?: string; model?: string;
      healthy?: boolean; latencyMs?: number; detail?: string;
    };
    if (!body.residentId) throw new Error("RELAY_RESIDENT_ID_REQUIRED");
    if (!body.adapterType) throw new Error("RELAY_RUNTIME_METADATA_REQUIRED");
    if (body.adapterType !== binding.adapterType) throw new Error("RELAY_RUNTIME_MISMATCH");
    if (binding.model && body.model !== binding.model) throw new Error("RELAY_RUNTIME_MISMATCH");
    if (cc.relayResident && cc.relayResident.residentId !== body.residentId) throw new Error("RELAY_RESIDENT_ID_MISMATCH");
    const resident = await upsertRelayHeartbeat({
      ccId: cc.id,
      residentId: body.residentId,
      machineLabel: body.machineLabel,
      adapterType: body.adapterType,
      model: body.model,
      healthy: body.healthy === true,
      latencyMs: body.latencyMs,
      detail: body.detail
    });
    return ok({ resident: { status: resident.status, protocolVersion: resident.protocolVersion, lastHeartbeatAt: resident.lastHeartbeatAt } });
  } catch (error) { return fail(error); }
}
