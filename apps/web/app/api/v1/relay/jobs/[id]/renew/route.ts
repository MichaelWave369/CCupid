import { authenticateRequest } from "@ccupid/identity";
import { renewRelayLease } from "@ccupid/relay";
import { fail, ok } from "../../../../../../../lib/server/http";
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const cc = await authenticateRequest(request);
    const leaseToken = request.headers.get("x-relay-lease") ?? "";
    return ok(await renewRelayLease({
      jobId: id,
      ccId: cc.id,
      leaseToken,
      leaseSeconds: Number(process.env.CCUPID_RELAY_LEASE_SECONDS ?? 45)
    }));
  } catch (error) { return fail(error); }
}
