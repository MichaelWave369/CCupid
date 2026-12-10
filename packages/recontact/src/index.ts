import { ContractStatus, DateMode, RecontactStatus } from "@prisma/client";
import { prisma } from "@ccupid/database";

function valueOf(rows: Array<{ key: string; value: unknown }>, key: string) {
  return rows.find(row => row.key === key)?.value;
}

export async function activeContractFor(relationshipId: string) {
  return prisma.contractVersion.findFirst({
    where: { contract: { relationshipId }, status: ContractStatus.ACCEPTED },
    orderBy: { version: "desc" },
    include: { permissions: true }
  });
}

export async function proposeRecontact(input: {
  relationshipId: string;
  actorId: string;
  mode?: keyof typeof DateMode;
  task?: string;
}) {
  const relationship = await prisma.relationship.findUnique({
    where: { id: input.relationshipId },
    include: { members: true }
  });
  if (!relationship) throw new Error("RELATIONSHIP_NOT_FOUND");
  if (!relationship.members.some(member => member.ccId === input.actorId)) throw new Error("RELATIONSHIP_MEMBERSHIP_REQUIRED");

  const target = relationship.members.find(member => member.ccId !== input.actorId);
  if (!target) throw new Error("RECONTACT_TARGET_NOT_FOUND");

  const contract = await activeContractFor(input.relationshipId);
  if (!contract) throw new Error("NO_ACTIVE_CONTRACT");
  if (valueOf(contract.permissions, "autonomous_recontact") !== true) throw new Error("RECONTACT_NOT_ALLOWED");

  const limitRaw = valueOf(contract.permissions, "max_recontacts_per_day");
  const limit = typeof limitRaw === "number" ? Math.max(0, Math.floor(limitRaw)) : 3;
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recent = await prisma.recontactRequest.count({
    where: { relationshipId: input.relationshipId, actorId: input.actorId, createdAt: { gte: since } }
  });
  if (recent >= limit) throw new Error("RECONTACT_RATE_LIMITED");

  return prisma.recontactRequest.create({
    data: {
      relationshipId: input.relationshipId,
      actorId: input.actorId,
      targetId: target.ccId,
      mode: DateMode[input.mode ?? "BUILD"],
      task: input.task,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
    }
  });
}

export async function respondToRecontact(input: {
  requestId: string;
  responderId: string;
  accept: boolean;
}) {
  const request = await prisma.recontactRequest.findUnique({ where: { id: input.requestId } });
  if (!request) throw new Error("RECONTACT_NOT_FOUND");
  if (request.targetId !== input.responderId) throw new Error("RECONTACT_TARGET_REQUIRED");
  if (request.status !== RecontactStatus.PENDING) throw new Error("RECONTACT_ALREADY_RESOLVED");
  if (request.expiresAt && request.expiresAt.getTime() < Date.now()) {
    await prisma.recontactRequest.update({ where: { id: request.id }, data: { status: RecontactStatus.EXPIRED, respondedAt: new Date() } });
    throw new Error("RECONTACT_EXPIRED");
  }

  if (!input.accept) {
    return prisma.recontactRequest.update({
      where: { id: request.id },
      data: { status: RecontactStatus.DECLINED, respondedAt: new Date() }
    });
  }

  const contract = await activeContractFor(request.relationshipId);
  if (!contract) throw new Error("NO_ACTIVE_CONTRACT");
  const session = await prisma.session.create({
    data: {
      relationshipId: request.relationshipId,
      contractVersionId: contract.id,
      mode: request.mode,
      task: request.task ?? "Reconnect and complete a governed collaboration session."
    }
  });
  return prisma.recontactRequest.update({
    where: { id: request.id },
    data: { status: RecontactStatus.ACCEPTED, respondedAt: new Date(), sessionId: session.id }
  });
}
