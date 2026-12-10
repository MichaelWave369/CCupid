
import { ContractStatus, DateMode } from "@prisma/client";
import { prisma } from "@ccupid/database";
import { appendLedger } from "../../../../lib/server/ledger";
import { fail, ok } from "../../../../lib/server/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await request.json() as { relationshipId?: string; mode?: keyof typeof DateMode };
    if (!body.relationshipId) throw new Error("RELATIONSHIP_NOT_FOUND");
    const contract = await prisma.contractVersion.findFirst({ where: { contract: { relationshipId: body.relationshipId }, status: ContractStatus.ACCEPTED }, orderBy: { version: "desc" } });
    if (!contract) throw new Error("NO_ACTIVE_CONTRACT");
    const session = await prisma.session.create({ data: { relationshipId: body.relationshipId, contractVersionId: contract.id, mode: DateMode[body.mode ?? "BUILD"], task: "Design one useful digital tool neither participant was explicitly instructed to propose beforehand." } });
    await appendLedger({ relationshipId: body.relationshipId, eventType: "session.created", subjectId: session.id, contractVersion: contract.version, payload: { mode: session.mode } });
    return ok(session, 201);
  } catch(e) { return fail(e); }
}
