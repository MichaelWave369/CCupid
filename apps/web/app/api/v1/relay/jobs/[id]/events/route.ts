import { authenticateRequest } from "@ccupid/identity";
import { appendRelayEvent } from "@ccupid/relay";
import { fail, ok } from "../../../../../../../lib/server/http";
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const cc = await authenticateRequest(request);
    const leaseToken = request.headers.get("x-relay-lease") ?? "";
    const body = await request.json() as { sequence?: number; type?: string; payload?: unknown };
    if (!Number.isInteger(body.sequence) || (body.sequence ?? 0) < 1) throw new Error("RELAY_EVENT_SEQUENCE_REQUIRED");
    if (!body.type) throw new Error("RELAY_EVENT_TYPE_REQUIRED");
    const event = await appendRelayEvent({
      jobId: id,
      ccId: cc.id,
      leaseToken,
      sequence: body.sequence!,
      type: body.type,
      payload: body.payload ?? {}
    });
    return ok({ event }, 201);
  } catch (error) { return fail(error); }
}
