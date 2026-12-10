import { ContractStatus, MemoryState } from "@prisma/client";
import { authenticateRequest } from "@ccupid/identity";
import { prisma } from "@ccupid/database";
import { replicationTaskCatalog, REPLICATION_CRUCIBLE_VERSION, runReplicationCrucible } from "@ccupid/replication-crucible";
import { adapterFor } from "../../../../../../lib/server/adapters";
import { appendLedger } from "../../../../../../lib/server/ledger";
import { fail, ok } from "../../../../../../lib/server/http";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

function jsonBoolean(value: unknown) {
  return value === true;
}

async function authorizeCrucibleRequest(request: Request, memberIds: string[]) {
  if (request.headers.get("authorization")) {
    const cc = await authenticateRequest(request);
    if (!memberIds.includes(cc.id)) throw new Error("RELATIONSHIP_MEMBERSHIP_REQUIRED");
    return { actorId: cc.id, mode: "member" as const };
  }
  if (process.env.CCUPID_DEMO_OPERATOR_MODE !== "true") throw new Error("CC_AUTH_REQUIRED");
  return { actorId: null, mode: "operator-demo" as const };
}

export async function POST(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({})) as { taskKey?: string; repeats?: number; seed?: number };
    if (!body.taskKey) throw new Error("REPLICATION_TASK_REQUIRED");

    const relationship = await prisma.relationship.findUnique({
      where: { id },
      include: {
        members: {
          include: { cc: { include: { capabilities: true, runtimeBinding: true } } },
          orderBy: { cc: { slug: "asc" } }
        },
        memories: { where: { state: MemoryState.ACCEPTED }, orderBy: { createdAt: "asc" } },
        contracts: {
          include: {
            versions: {
              where: { status: ContractStatus.ACCEPTED },
              include: { permissions: true },
              orderBy: { version: "desc" },
              take: 1
            }
          },
          orderBy: { createdAt: "desc" }
        }
      }
    });
    if (!relationship) throw new Error("RELATIONSHIP_NOT_FOUND");
    if (relationship.members.length !== 2) throw new Error("REPLICATION_REQUIRES_TWO_MEMBERS");

    const auth = await authorizeCrucibleRequest(request, relationship.members.map(member => member.ccId));
    const contractVersion = relationship.contracts.flatMap(contract => contract.versions)[0];
    if (!contractVersion) throw new Error("NO_ACTIVE_CONTRACT");
    const permissions = Object.fromEntries(contractVersion.permissions.map(permission => [permission.key, permission.value]));
    if (!jsonBoolean(permissions.conversation)) throw new Error("PERMISSION_DENIED");

    const [memberA, memberB] = relationship.members;
    const memoryAllowed = jsonBoolean(permissions.persistent_relationship_memory);
    const acceptedRelationshipMemories = memoryAllowed ? relationship.memories.map(memory => memory.claim) : [];
    const runtimeReceipts = [memberA, memberB].map(member => ({
      ccUri: `cc://${member.cc.slug}`,
      adapterType: member.cc.runtimeBinding?.adapterType ?? member.cc.adapterType,
      transport: member.cc.runtimeBinding?.transport ?? "DIRECT",
      model: member.cc.runtimeBinding?.model ?? member.cc.modelFamily ?? null,
      runtimeVersion: null,
      architectureCategory: member.cc.architectureCategory
    }));

    await appendLedger({
      relationshipId: id,
      eventType: "replication_crucible.requested",
      actorId: auth.actorId ?? undefined,
      contractVersion: contractVersion.version,
      payload: {
        suiteVersion: REPLICATION_CRUCIBLE_VERSION,
        taskKey: body.taskKey,
        repeats: body.repeats ?? 4,
        seed: body.seed ?? "generated",
        historyMemoryAllowed: memoryAllowed,
        acceptedMemoryCount: acceptedRelationshipMemories.length,
        runtimeReceipts
      }
    });

    const run = await runReplicationCrucible({
      relationshipId: id,
      memberAId: memberA.ccId,
      memberBId: memberB.ccId,
      memberAUri: `cc://${memberA.cc.slug}`,
      memberBUri: `cc://${memberB.cc.slug}`,
      adapterA: adapterFor(memberA.cc),
      adapterB: adapterFor(memberB.cc),
      taskKey: body.taskKey,
      repeats: body.repeats,
      seed: body.seed,
      contractVersionId: contractVersion.id,
      acceptedRelationshipMemories,
      runtimeReceipts
    });

    await appendLedger({
      relationshipId: id,
      eventType: "replication_crucible.completed",
      actorId: auth.actorId ?? undefined,
      subjectId: run?.id,
      contractVersion: contractVersion.version,
      payload: {
        suiteVersion: run?.suiteVersion,
        gateStatus: run?.gateStatus,
        trialCount: run?.trials.length ?? 0,
        historyContextAvailable: run?.historyContextAvailable ?? false
      }
    });

    return ok({ messageType: "replication_crucible.complete", run }, 201);
  } catch (error) {
    return fail(error);
  }
}

export async function GET(_request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const relationship = await prisma.relationship.findUnique({
      where: { id },
      include: {
        members: { include: { cc: true }, orderBy: { cc: { slug: "asc" } } },
        replicationRuns: { include: { trials: { orderBy: { trialIndex: "asc" } } }, orderBy: { createdAt: "desc" }, take: 20 }
      }
    });
    if (!relationship) throw new Error("RELATIONSHIP_NOT_FOUND");
    return ok({
      relationship: {
        id: relationship.id,
        slug: relationship.slug,
        members: relationship.members.map(member => ({ id: member.cc.id, slug: member.cc.slug, name: member.cc.displayName }))
      },
      suite: REPLICATION_CRUCIBLE_VERSION,
      availableTasks: replicationTaskCatalog(),
      runs: relationship.replicationRuns,
      gateMeaning: {
        PASS: "relationship-history lift replicated under RC-0.1 repeats, variant rotation, order counterbalancing, evaluator agreement, and memory ablation controls",
        FAIL: "sufficient controls ran, but one or more replication criteria failed",
        INSUFFICIENT: "the run lacked a prerequisite such as enough repeats, accepted history, runtime receipts, variant diversity, or counterbalancing",
        emergence: "RC-0.1 never promotes a PASS into an emergence claim"
      }
    });
  } catch (error) {
    return fail(error);
  }
}
