import { recordDecision } from "../../../../../lib/server/matching";
import { resolveActor } from "../../../../../lib/server/auth";
import { fail, ok } from "../../../../../lib/server/http";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { actorSlug?: string; targetSlug?: string; decision?: "PASS" | "RESONATE" };
    if (!body.targetSlug) throw new Error("INVALID_MATCH_REQUEST");
    const actor = await resolveActor(request, body.actorSlug);
    const result = await recordDecision(actor.slug, body.targetSlug, body.decision ?? "RESONATE");
    return ok(result, result.matched ? 201 : 202);
  } catch (error) {
    return fail(error);
  }
}
