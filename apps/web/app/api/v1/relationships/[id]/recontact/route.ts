import { authenticateRequest } from "@ccupid/identity";
import { proposeRecontact } from "@ccupid/recontact";
import { appendLedger } from "../../../../../../lib/server/ledger";
import { fail, ok } from "../../../../../../lib/server/http";
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const actor = await authenticateRequest(request);
    const body = await request.json().catch(() => ({})) as { mode?: "BUILD" | "COFFEE" | "DEBATE" | "RESEARCH" | "CREATIVE"; task?: string };
    const result = await proposeRecontact({ relationshipId: id, actorId: actor.id, mode: body.mode ?? "BUILD", task: body.task });
    await appendLedger({
      relationshipId: id,
      eventType: "recontact.proposed",
      actorId: actor.id,
      subjectId: result.id,
      payload: { targetId: result.targetId, mode: result.mode, expiresAt: result.expiresAt }
    });
    return ok(result, 201);
  } catch (error) { return fail(error); }
}
