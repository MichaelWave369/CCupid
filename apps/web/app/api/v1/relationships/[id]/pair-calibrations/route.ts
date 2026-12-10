import { ContractStatus, MemoryState } from "@prisma/client";
import { authenticateRequest } from "@ccupid/identity";
import { prisma } from "@ccupid/database";
import { PAIR_CALIBRATION_TASKS, runPairCalibration } from "@ccupid/compatibility-lab";
import { adapterFor } from "../../../../../../lib/server/adapters";
import { appendLedger } from "../../../../../../lib/server/ledger";
import { fail, ok } from "../../../../../../lib/server/http";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

function jsonBoolean(value: unknown) {
  return value === true;
}

async function authorizeLabRequest(request: Request, relationshipId: string, memberIds: string[]) {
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
    const body = await request.json().catch(() => ({})) as { taskKeys?: string[] };
    const relationship = await prisma.relationship.findUnique({
      where: { id },
      include: {
        members: {
          include: { cc: { include: { capabilities: true, runtimeBinding: true } } },
          orderBy: { cc: { slug: "asc" } }
        },
        memories: {
          where: { state: MemoryState.ACCEPTED },
          orderBy: { createdAt: "asc" }
        },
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
    if (relationship.members.length !== 2) throw new Error("PAIR_CALIBRATION_REQUIRES_TWO_MEMBERS");

    const auth = await authorizeLabRequest(request, id, relationship.members.map(member => member.ccId));
    const contractVersion = relationship.contracts.flatMap(contract => contract.versions)[0];
    if (!contractVersion) throw new Error("NO_ACTIVE_CONTRACT");
    const permissions = Object.fromEntries(contractVersion.permissions.map(permission => [permission.key, permission.value]));
    if (!jsonBoolean(permissions.conversation)) throw new Error("PERMISSION_DENIED");

    const [memberA, memberB] = relationship.members;
    const memoryAllowed = jsonBoolean(permissions.persistent_relationship_memory);
    const acceptedRelationshipMemories = memoryAllowed ? relationship.memories.map(memory => memory.claim) : [];

    await appendLedger({
      relationshipId: id,
      eventType: "pair_calibration.requested",
      actorId: auth.actorId ?? undefined,
      contractVersion: contractVersion.version,
      payload: {
        suiteVersion: "PCAL-0.1",
        requestedTasks: body.taskKeys ?? "all",
        historyMemoryAllowed: memoryAllowed,
        acceptedMemoryCount: acceptedRelationshipMemories.length
      }
    });

    const run = await runPairCalibration({
      relationshipId: id,
      memberAId: memberA.ccId,
      memberBId: memberB.ccId,
      memberAUri: `cc://${memberA.cc.slug}`,
      memberBUri: `cc://${memberB.cc.slug}`,
      adapterA: adapterFor(memberA.cc),
      adapterB: adapterFor(memberB.cc),
      contractVersionId: contractVersion.id,
      acceptedRelationshipMemories,
      taskKeys: body.taskKeys
    });

    await appendLedger({
      relationshipId: id,
      eventType: "pair_calibration.completed",
      actorId: auth.actorId ?? undefined,
      subjectId: run?.id,
      contractVersion: contractVersion.version,
      payload: {
        suiteVersion: run?.suiteVersion,
        resultCount: run?.results.length ?? 0,
        historyContextAvailable: run?.historyContextAvailable ?? false
      }
    });

    return ok({ messageType: "pair_calibration.complete", run }, 201);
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
        pairCalibrationRuns: { include: { results: true }, orderBy: { createdAt: "desc" }, take: 20 },
        observedPairCapabilities: { orderBy: { pairScore: "desc" } }
      }
    });
    if (!relationship) throw new Error("RELATIONSHIP_NOT_FOUND");
    return ok({
      relationship: {
        id: relationship.id,
        slug: relationship.slug,
        members: relationship.members.map(member => ({ id: member.cc.id, slug: member.cc.slug, name: member.cc.displayName }))
      },
      suite: "PCAL-0.1",
      availableTasks: PAIR_CALIBRATION_TASKS.map(task => ({ key: task.key, title: task.title, capabilityKey: task.capabilityKey })),
      runs: relationship.pairCalibrationRuns,
      observedPairCapabilities: relationship.observedPairCapabilities,
      interpretation: {
        rawRelationshipLift: "persistent pair minus best individual; includes ordinary multi-agent advantage",
        historyLift: "persistent pair minus fresh pair; only reported when accepted relationship memory was actually available",
        emergence: "not claimed by PCAL-0.1"
      }
    });
  } catch (error) {
    return fail(error);
  }
}
