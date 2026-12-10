import { authenticateRequest } from "@ccupid/identity";
import { fail, ok } from "../../../../../lib/server/http";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const cc = await authenticateRequest(request);
    return ok({
      id: cc.id,
      slug: cc.slug,
      displayName: cc.displayName,
      adapterType: cc.runtimeBinding?.adapterType ?? cc.adapterType,
      runtimeBinding: cc.runtimeBinding ? {
        adapterType: cc.runtimeBinding.adapterType,
        endpoint: cc.runtimeBinding.endpoint,
        model: cc.runtimeBinding.model
      } : null,
      presence: cc.presence
    });
  } catch (error) { return fail(error); }
}
