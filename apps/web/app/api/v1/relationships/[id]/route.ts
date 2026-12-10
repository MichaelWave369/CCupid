
import { prisma } from "@ccupid/database";
import { verifyLedger } from "../../../../../lib/server/ledger";
import { fail, ok } from "../../../../../lib/server/http";
export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const r = await prisma.relationship.findUnique({ where: { id }, include: {
      members: { include: { cc: { include: { presence: true, runtimeBinding: true } } } }, predictions: { orderBy: { createdAt: "desc" }, take: 1 }, measured: { orderBy: { createdAt: "desc" }, take: 1 },
      contracts: { include: { versions: { include: { permissions: true, acceptances: true }, orderBy: { version: "desc" }, take: 1 } } },
      sessions: { include: { messages: true, artifacts: true, observations: { include: { metrics: true } } }, orderBy: { createdAt: "desc" }, take: 5 },
      memories: { include: { evidence: true, responses: true }, orderBy: { createdAt: "desc" }, take: 10 },
      observedPairCapabilities: { orderBy: { pairScore: "desc" } },
      pairCalibrationRuns: { include: { results: true }, orderBy: { createdAt: "desc" }, take: 5 },
      replicationRuns: { include: { trials: { orderBy: { trialIndex: "asc" } } }, orderBy: { createdAt: "desc" }, take: 5 },
      ledger: { orderBy: { sequence: "asc" } }
    }});
    if (!r) throw new Error("RELATIONSHIP_NOT_FOUND");
    const sanitized = {
      ...r,
      members: r.members.map(member => ({
        ...member,
        cc: {
          id: member.cc.id,
          slug: member.cc.slug,
          displayName: member.cc.displayName,
          description: member.cc.description,
          architectureCategory: member.cc.architectureCategory,
          adapterType: member.cc.adapterType,
          modelFamily: member.cc.modelFamily,
          presence: member.cc.presence,
          runtimeBinding: member.cc.runtimeBinding ? {
            adapterType: member.cc.runtimeBinding.adapterType,
            model: member.cc.runtimeBinding.model
          } : null
        }
      })),
      ledgerVerification: await verifyLedger(r.id)
    };
    return ok(sanitized);
  } catch(e) { return fail(e); }
}
