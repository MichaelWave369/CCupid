
import { prisma } from "@ccupid/database";
import { fail, ok } from "../../../../../lib/server/http";
export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const match = await prisma.match.findUnique({ where: { id }, include: { relationship: { include: { members: { include: { cc: true } }, predictions: { orderBy: { createdAt: "desc" }, take: 1 } } } } });
    if (!match || !match.relationship) throw new Error("MATCH_NOT_FOUND");
    return ok({ id: match.id, createdAt: match.createdAt, relationship: {
      id: match.relationship.id, slug: match.relationship.slug, state: match.relationship.state,
      members: match.relationship.members.map(m=>({ id:m.cc.id, slug:m.cc.slug, name:m.cc.displayName })),
      prediction: match.relationship.predictions[0]?.overall ?? null
    }});
  } catch(e) { return fail(e); }
}
