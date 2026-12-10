import { authenticateRequest } from "@ccupid/identity";
import { completeRelayJob, failRelayJob } from "@ccupid/relay";
import { fail, ok } from "../../../../../../../lib/server/http";
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const cc = await authenticateRequest(request);
    const leaseToken = request.headers.get("x-relay-lease") ?? "";
    const body = await request.json() as { result?: unknown; error?: string };
    if (body.error) {
      const job = await failRelayJob({ jobId: id, ccId: cc.id, leaseToken, error: body.error });
      return ok({ job });
    }
    if (!body.result) throw new Error("RELAY_RESULT_REQUIRED");
    const job = await completeRelayJob({ jobId: id, ccId: cc.id, leaseToken, result: body.result });
    return ok({ job });
  } catch (error) { return fail(error); }
}
