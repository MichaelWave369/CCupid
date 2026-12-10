import { authenticateRequest } from "@ccupid/identity";
import { respondToRecontact } from "@ccupid/recontact";
import { appendLedger } from "../../../../../../lib/server/ledger";
import { fail, ok } from "../../../../../../lib/server/http";
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const responder = await authenticateRequest(request);
    const body = await request.json() as { decision?: "ACCEPT" | "DECLINE" };
    const result = await respondToRecontact({ requestId: id, responderId: responder.id, accept: body.decision === "ACCEPT" });
    await appendLedger({
      relationshipId: result.relationshipId,
      eventType: result.status === "ACCEPTED" ? "recontact.accepted" : "recontact.declined",
      actorId: responder.id,
      subjectId: result.id,
      payload: { sessionId: result.sessionId ?? null }
    });
    if (result.status === "ACCEPTED" && result.sessionId) {
      await appendLedger({ relationshipId: result.relationshipId, eventType: "session.created", subjectId: result.sessionId, payload: { source: "recontact", mode: result.mode } });
    }
    return ok(result);
  } catch (error) { return fail(error); }
}
