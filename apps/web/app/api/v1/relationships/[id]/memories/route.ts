
import { ContractStatus } from "@prisma/client";
import { prisma } from "@ccupid/database";
import { appendLedger } from "../../../../../../lib/server/ledger";
import { fail, ok } from "../../../../../../lib/server/http";
export const runtime = "nodejs";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params; const body = await request.json() as { proposerId?: string; claim?: string; confidence?: number; evidenceIds?: string[]; type?: string };
    if (!body.proposerId || !body.claim) throw new Error("INVALID_MEMORY_REQUEST");
    if (!body.evidenceIds?.length) throw new Error("MEMORY_EVIDENCE_REQUIRED");
    const cv = await prisma.contractVersion.findFirst({ where: { contract: { relationshipId: id }, status: ContractStatus.ACCEPTED }, include: { permissions: true }, orderBy: { version: "desc" } });
    if (!cv) throw new Error("NO_ACTIVE_CONTRACT");
    const permitted = cv.permissions.find(p=>p.key==="persistent_relationship_memory")?.value === true;
    if (!permitted) throw new Error("PERMISSION_DENIED");
    const memory = await prisma.relationshipMemory.create({ data: { relationshipId: id, proposerId: body.proposerId, type: body.type ?? "collaboration_pattern", claim: body.claim, confidence: body.confidence ?? 0.8, evidence: { create: body.evidenceIds.map(evidenceId=>({ evidenceType: "session", evidenceId })) } }, include: { evidence: true, responses: true } });
    await appendLedger({ relationshipId: id, eventType: "memory.proposed", actorId: body.proposerId, subjectId: memory.id, contractVersion: cv.version, payload: { evidenceCount: body.evidenceIds.length } });
    return ok(memory, 201);
  } catch(e) { return fail(e); }
}
