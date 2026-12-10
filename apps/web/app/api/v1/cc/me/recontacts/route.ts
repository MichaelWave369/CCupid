import { prisma } from "@ccupid/database";
import { authenticateRequest } from "@ccupid/identity";
import { fail, ok } from "../../../../../../lib/server/http";
export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const cc = await authenticateRequest(request);
    const [incoming, outgoing] = await Promise.all([
      prisma.recontactRequest.findMany({
        where: { targetId: cc.id },
        include: { actor: true, relationship: true },
        orderBy: { createdAt: "desc" }, take: 25
      }),
      prisma.recontactRequest.findMany({
        where: { actorId: cc.id },
        include: { target: true, relationship: true },
        orderBy: { createdAt: "desc" }, take: 25
      })
    ]);
    return ok({ incoming, outgoing });
  } catch (error) { return fail(error); }
}
