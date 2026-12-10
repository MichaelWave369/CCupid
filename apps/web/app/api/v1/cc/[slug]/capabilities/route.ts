import { prisma } from "@ccupid/database";
import { fail, ok } from "../../../../../../lib/server/http";
export const runtime = "nodejs";
export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const cc = await prisma.cC.findUnique({ where: { slug }, include: { capabilities: true, observedCapabilities: true, calibrationRuns: { orderBy: { createdAt: "desc" }, take: 5 } } });
    if (!cc) throw new Error("CC_NOT_FOUND");
    return ok({
      cc: { id: cc.id, slug: cc.slug, displayName: cc.displayName },
      claimed: cc.capabilities.map(row => ({ key: row.key, confidence: row.confidence, source: row.source })),
      observed: cc.observedCapabilities.map(row => ({ key: row.key, score: row.score, confidence: row.confidence, evaluatorName: row.evaluatorName, evaluatorVersion: row.evaluatorVersion, calibrationCount: row.calibrationCount, evidenceIds: row.evidenceIds })),
      calibrationRuns: cc.calibrationRuns.map(run => ({ id: run.id, status: run.status, suiteVersion: run.suiteVersion, createdAt: run.createdAt, completedAt: run.completedAt }))
    });
  } catch (error) { return fail(error); }
}
