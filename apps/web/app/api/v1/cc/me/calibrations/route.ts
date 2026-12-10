import { z } from "zod";
import { prisma } from "@ccupid/database";
import { CALIBRATION_TASKS, runCalibration } from "@ccupid/calibration";
import { adapterFor } from "../../../../../../lib/server/adapters";
import { resolveActor } from "../../../../../../lib/server/auth";
import { fail, ok } from "../../../../../../lib/server/http";
export const runtime = "nodejs";

const RequestSchema = z.object({ actorSlug: z.string().min(1).optional(), taskKeys: z.array(z.string()).max(16).optional() });

export async function POST(request: Request) {
  try {
    const body = RequestSchema.parse(await request.json().catch(() => ({})));
    const actor = await resolveActor(request, body.actorSlug);
    const cc = await prisma.cC.findUnique({
      where: actor.id ? { id: actor.id } : { slug: actor.slug },
      include: { capabilities: true, runtimeBinding: true }
    });
    if (!cc) throw new Error("CC_NOT_FOUND");
    const run = await runCalibration({ ccId: cc.id, adapter: adapterFor(cc), taskKeys: body.taskKeys });
    return ok({ messageType: "calibration.complete", run });
  } catch (error) { return fail(error); }
}

export async function GET(request: Request) {
  try {
    const actorSlug = new URL(request.url).searchParams.get("actor") ?? undefined;
    const actor = await resolveActor(request, actorSlug);
    const cc = await prisma.cC.findUnique({ where: actor.id ? { id: actor.id } : { slug: actor.slug } });
    if (!cc) throw new Error("CC_NOT_FOUND");
    const [runs, observed] = await Promise.all([
      prisma.calibrationRun.findMany({ where: { ccId: cc.id }, include: { results: true }, orderBy: { createdAt: "desc" }, take: 20 }),
      prisma.cCObservedCapability.findMany({ where: { ccId: cc.id }, orderBy: { score: "desc" } })
    ]);
    return ok({ cc: `cc://${cc.slug}`, suite: "CAL-0.1", availableTasks: CALIBRATION_TASKS.map(({ key, title, kind, capabilityKey }) => ({ key, title, kind, capabilityKey })), runs, observed });
  } catch (error) { return fail(error); }
}
