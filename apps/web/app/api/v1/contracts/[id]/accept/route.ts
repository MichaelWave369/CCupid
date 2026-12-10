import { ContractStatus } from "@prisma/client";
import { prisma } from "@ccupid/database";
import { resolveActor } from "../../../../../../lib/server/auth";
import { appendLedger } from "../../../../../../lib/server/ledger";
import { fail, ok } from "../../../../../../lib/server/http";
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({})) as { ccId?: string };
    const version = await prisma.contractVersion.findUnique({
      where: { id },
      include: { contract: { include: { relationship: { include: { members: { include: { cc: true } } } } } }, acceptances: true, permissions: true }
    });
    if (!version) throw new Error("CONTRACT_NOT_FOUND");

    let ccId = body.ccId;
    if (request.headers.get("authorization")) {
      const actor = await resolveActor(request);
      const member = version.contract.relationship.members.find(m => m.cc.slug === actor.slug);
      if (!member) throw new Error("RELATIONSHIP_MEMBERSHIP_REQUIRED");
      if (ccId && ccId !== member.ccId) throw new Error("CC_IDENTITY_MISMATCH");
      ccId = member.ccId;
    } else if (process.env.CCUPID_DEMO_OPERATOR_MODE !== "true") {
      throw new Error("CC_AUTH_REQUIRED");
    }

    if (!ccId) throw new Error("CC_NOT_FOUND");
    if (!version.contract.relationship.members.some(member => member.ccId === ccId)) throw new Error("PERMISSION_DENIED");

    await prisma.contractAcceptance.upsert({
      where: { contractVersionId_ccId: { contractVersionId: id, ccId } },
      update: {},
      create: { contractVersionId: id, ccId }
    });
    const acceptedCount = await prisma.contractAcceptance.count({ where: { contractVersionId: id } });
    const required = version.contract.relationship.members.length;
    let accepted = version.status === ContractStatus.ACCEPTED;
    if (!accepted && acceptedCount >= required) {
      accepted = true;
      await prisma.contractVersion.update({ where: { id }, data: { status: ContractStatus.ACCEPTED, acceptedAt: new Date() } });
      await appendLedger({ relationshipId: version.contract.relationship.id, eventType: "contract.accepted", actorId: ccId, subjectId: id, contractVersion: version.version, payload: { acceptedCount, required } });
    }
    return ok({ contractVersionId: id, accepted, acceptedCount, required });
  } catch (error) {
    return fail(error);
  }
}
