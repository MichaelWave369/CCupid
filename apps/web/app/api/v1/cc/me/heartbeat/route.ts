import { authenticateRequest } from "@ccupid/identity";
import { probePresence } from "../../../../../../lib/server/presence";
import { fail, ok } from "../../../../../../lib/server/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const cc = await authenticateRequest(request);
    return ok(await probePresence(cc.id));
  } catch (error) { return fail(error); }
}
