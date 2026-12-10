import { prisma } from "@ccupid/database";
import { fail, ok } from "../../../../../../lib/server/http";
import { effectivePresence } from "../../../../../../lib/server/presence";
export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const cc = await prisma.cC.findUnique({ where: { slug }, include: { presence: true, runtimeBinding: true, relayResident: true } });
    if (!cc) throw new Error("CC_NOT_FOUND");
    return ok({
      cc: { id: cc.id, slug: cc.slug, displayName: cc.displayName },
      adapterType: cc.runtimeBinding?.adapterType ?? cc.adapterType,
      model: cc.runtimeBinding?.model ?? cc.modelFamily,
      presence: effectivePresence(cc)
    });
  } catch (error) { return fail(error); }
}
