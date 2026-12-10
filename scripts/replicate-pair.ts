import { ContractStatus, MemoryState } from "@prisma/client";
import { prisma } from "@ccupid/database";
import { runReplicationCrucible } from "@ccupid/replication-crucible";
import { adapterFor } from "../apps/web/lib/server/adapters";

const lookup = process.argv[2];
if (!lookup) throw new Error("Usage: npm run pair:replicate -- <relationship-id-or-slug> <task-key> [repeats] [seed]");
const taskKey = process.argv[3];
if (!taskKey) throw new Error("REPLICATION_TASK_REQUIRED");
const repeats = process.argv[4] ? Number(process.argv[4]) : 4;
const seed = process.argv[5] ? Number(process.argv[5]) : 369;

const relationship = await prisma.relationship.findFirst({
  where: { OR: [{ id: lookup }, { slug: lookup }] },
  include: {
    members: { include: { cc: { include: { capabilities: true, runtimeBinding: true } } }, orderBy: { cc: { slug: "asc" } } },
    memories: { where: { state: MemoryState.ACCEPTED }, orderBy: { createdAt: "asc" } },
    contracts: {
      include: { versions: { where: { status: ContractStatus.ACCEPTED }, include: { permissions: true }, orderBy: { version: "desc" }, take: 1 } },
      orderBy: { createdAt: "desc" }
    }
  }
});
if (!relationship) throw new Error("RELATIONSHIP_NOT_FOUND");
if (relationship.members.length !== 2) throw new Error("REPLICATION_REQUIRES_TWO_MEMBERS");
const contractVersion = relationship.contracts.flatMap(contract => contract.versions)[0];
if (!contractVersion) throw new Error("NO_ACTIVE_CONTRACT");
const permissions = Object.fromEntries(contractVersion.permissions.map(permission => [permission.key, permission.value]));
if (permissions.conversation !== true) throw new Error("PERMISSION_DENIED");
const memoryAllowed = permissions.persistent_relationship_memory === true;
const [a, b] = relationship.members;
const runtimeReceipts = [a, b].map(member => ({
  ccUri: `cc://${member.cc.slug}`,
  adapterType: member.cc.runtimeBinding?.adapterType ?? member.cc.adapterType,
  transport: member.cc.runtimeBinding?.transport ?? "DIRECT",
  model: member.cc.runtimeBinding?.model ?? member.cc.modelFamily ?? null,
  runtimeVersion: null,
  architectureCategory: member.cc.architectureCategory
}));

const run = await runReplicationCrucible({
  relationshipId: relationship.id,
  memberAId: a.ccId,
  memberBId: b.ccId,
  memberAUri: `cc://${a.cc.slug}`,
  memberBUri: `cc://${b.cc.slug}`,
  adapterA: adapterFor(a.cc),
  adapterB: adapterFor(b.cc),
  contractVersionId: contractVersion.id,
  acceptedRelationshipMemories: memoryAllowed ? relationship.memories.map(memory => memory.claim) : [],
  runtimeReceipts,
  taskKey,
  repeats,
  seed
});

console.log(JSON.stringify({
  id: run?.id,
  status: run?.status,
  gateStatus: run?.gateStatus,
  relationship: `rel://${relationship.slug}`,
  taskKey: run?.taskKey,
  repeats: run?.repeats,
  seed: run?.seed,
  historyContextAvailable: run?.historyContextAvailable,
  summary: run?.summary,
  gateReasons: run?.gateReasons
}, null, 2));
await prisma.$disconnect();
