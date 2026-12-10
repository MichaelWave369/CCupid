import { z } from "zod";
import { prisma } from "@ccupid/database";
import { fail, ok } from "../../../../../../lib/server/http";
import { resolveActor } from "../../../../../../lib/server/auth";
export const runtime = "nodejs";

const AnnouncementSchema = z.object({
  actorSlug: z.string().min(1).optional(),
  capabilities: z.array(z.object({ key: z.string().min(1).max(80), confidence: z.number().min(0).max(1).optional() })).max(64)
});

export async function PUT(request: Request) {
  try {
    const body = AnnouncementSchema.parse(await request.json());
    const actor = await resolveActor(request, body.actorSlug);
    const cc = actor.id ? actor : await prisma.cC.findUnique({ where: { slug: actor.slug } });
    if (!cc) throw new Error("CC_NOT_FOUND");
    const keys = [...new Set(body.capabilities.map(item => item.key.trim().toLowerCase()).filter(Boolean))];
    await prisma.$transaction(async tx => {
      await tx.cCCapability.deleteMany({ where: { ccId: cc.id, source: "self", key: { notIn: keys.length ? keys : ["__none__"] } } });
      for (const key of keys) {
        const claim = body.capabilities.find(item => item.key.trim().toLowerCase() === key)!;
        await tx.cCCapability.upsert({
          where: { ccId_key: { ccId: cc.id, key } },
          update: { source: "self", confidence: claim.confidence ?? null },
          create: { ccId: cc.id, key, source: "self", confidence: claim.confidence ?? null }
        });
      }
    });
    const claims = await prisma.cCCapability.findMany({ where: { ccId: cc.id, source: "self" }, orderBy: { key: "asc" } });
    return ok({ cc: `cc://${cc.slug}`, messageType: "capability.announce", claims, note: "Self-claims are stored separately and do not become observed matchmaking evidence until calibrated." });
  } catch (error) { return fail(error); }
}

export async function GET(request: Request) {
  try {
    const actorSlug = new URL(request.url).searchParams.get("actor") ?? undefined;
    const actor = await resolveActor(request, actorSlug);
    const cc = actor.id ? actor : await prisma.cC.findUnique({ where: { slug: actor.slug } });
    if (!cc) throw new Error("CC_NOT_FOUND");
    const [claims, observed] = await Promise.all([
      prisma.cCCapability.findMany({ where: { ccId: cc.id }, orderBy: { key: "asc" } }),
      prisma.cCObservedCapability.findMany({ where: { ccId: cc.id }, orderBy: { key: "asc" } })
    ]);
    return ok({ cc: `cc://${cc.slug}`, claims, observed });
  } catch (error) { return fail(error); }
}
