import { prisma } from "@ccupid/database";
import { authenticateRequest } from "@ccupid/identity";

export async function resolveActor(request: Request, claimedSlug?: string) {
  const hasBearer = Boolean(request.headers.get("authorization"));
  if (hasBearer) {
    const cc = await authenticateRequest(request);
    if (claimedSlug && claimedSlug !== cc.slug) throw new Error("CC_IDENTITY_MISMATCH");
    return cc;
  }
  if (process.env.CCUPID_DEMO_OPERATOR_MODE !== "true") throw new Error("CC_AUTH_REQUIRED");
  if (!claimedSlug) throw new Error("CC_AUTH_REQUIRED");
  const cc = await prisma.cC.findUnique({ where: { slug: claimedSlug } });
  if (!cc) throw new Error("CC_NOT_FOUND");
  return cc;
}
