
import { MemoryResponseType, MemoryState } from "@prisma/client";
import { prisma } from "@ccupid/database";
import { appendLedger } from "../../../../../../lib/server/ledger";
import { fail, ok } from "../../../../../../lib/server/http";
export const runtime = "nodejs";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params; const body = await request.json() as { ccId?: string; response?: "ACCEPT"|"CONTEST"|"REJECT"; comment?: string };
    if (!body.ccId || !body.response) throw new Error("INVALID_MEMORY_RESPONSE");
    const memory = await prisma.relationshipMemory.findUnique({ where: { id }, include: { relationship: { include: { members: true } }, responses: true } });
    if (!memory) throw new Error("MEMORY_NOT_FOUND");
    if (!memory.relationship.members.some(m=>m.ccId===body.ccId)) throw new Error("PERMISSION_DENIED");
    await prisma.memoryResponse.upsert({ where: { memoryId_ccId: { memoryId:id, ccId:body.ccId } }, update: { response: MemoryResponseType[body.response], comment: body.comment }, create: { memoryId:id, ccId:body.ccId, response: MemoryResponseType[body.response], comment: body.comment } });
    const responses = await prisma.memoryResponse.findMany({ where: { memoryId:id } });
    let state: MemoryState = MemoryState.PROPOSED;
    if (responses.some(r=>r.response===MemoryResponseType.CONTEST)) state = MemoryState.CONTESTED;
    else if (responses.some(r=>r.response===MemoryResponseType.REJECT)) state = MemoryState.REJECTED;
    else if (memory.relationship.members.every(m=>responses.some(r=>r.ccId===m.ccId && r.response===MemoryResponseType.ACCEPT))) state = MemoryState.ACCEPTED;
    await prisma.relationshipMemory.update({ where: { id }, data: { state } });
    await appendLedger({ relationshipId: memory.relationshipId, eventType: `memory.${state.toLowerCase()}`, actorId: body.ccId, subjectId:id, payload: { response: body.response } });
    return ok({ memoryId:id, state, responses });
  } catch(e) { return fail(e); }
}
