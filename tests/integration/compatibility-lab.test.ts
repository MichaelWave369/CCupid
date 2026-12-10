import { afterAll, describe, expect, it } from "vitest";
import { RuntimeType } from "@prisma/client";
import { prisma } from "@ccupid/database";
import type { CCAdapter, CCInput, CCOutput } from "@ccupid/adapters";
import { runPairCalibration } from "@ccupid/compatibility-lab";
import type { CCIdentity } from "@ccupid/schemas";

class PairTestAdapter implements CCAdapter {
  readonly adapterType = "pair-test";
  constructor(private readonly identity: CCIdentity, private readonly role: "a" | "b") {}
  async connect() {}
  async disconnect() {}
  async healthCheck() { return { healthy: true }; }
  async getIdentity() { return this.identity; }
  async getCapabilities() { return []; }
  async send(input: CCInput): Promise<CCOutput> {
    if (this.role === "a") return { message: "The claim could fail because of a confound and bias.", metadata: {} };
    if (input.relationshipContext) {
      return { message: "Use a fresh pair control and compare data; revise the claim conditionally based on evidence and measured results.", metadata: {} };
    }
    return { message: "Use a fresh pair control and compare against a baseline.", metadata: {} };
  }
}

const ids: string[] = [];

afterAll(async () => {
  for (const id of ids) await prisma.relationship.delete({ where: { id } }).catch(() => undefined);
  await prisma.cC.deleteMany({ where: { slug: { in: ["pcal-a-test", "pcal-b-test"] } } });
  await prisma.$disconnect();
});

describe("Compatibility Lab PCAL-0.1", () => {
  it("stores four controlled arms and only reports history lift when accepted history exists", async () => {
    const a = await prisma.cC.upsert({
      where: { slug: "pcal-a-test" }, update: {},
      create: { slug: "pcal-a-test", displayName: "PCAL A", architectureCategory: "test", runtimeType: RuntimeType.LOCAL, adapterType: "pair-test", persistentMemory: true }
    });
    const b = await prisma.cC.upsert({
      where: { slug: "pcal-b-test" }, update: {},
      create: { slug: "pcal-b-test", displayName: "PCAL B", architectureCategory: "test", runtimeType: RuntimeType.LOCAL, adapterType: "pair-test", persistentMemory: true }
    });
    const relationship = await prisma.relationship.create({
      data: {
        slug: `pcal-test-${Date.now()}`,
        members: { create: [{ ccId: a.id }, { ccId: b.id }] }
      }
    });
    ids.push(relationship.id);
    const identityA: CCIdentity = { id: "cc://pcal-a-test", displayName: "PCAL A", architectureCategory: "test", adapterType: "pair-test", capabilities: [], interests: [] };
    const identityB: CCIdentity = { id: "cc://pcal-b-test", displayName: "PCAL B", architectureCategory: "test", adapterType: "pair-test", capabilities: [], interests: [] };

    const withHistory = await runPairCalibration({
      relationshipId: relationship.id,
      memberAId: a.id,
      memberBId: b.id,
      memberAUri: identityA.id,
      memberBUri: identityB.id,
      adapterA: new PairTestAdapter(identityA, "a"),
      adapterB: new PairTestAdapter(identityB, "b"),
      acceptedRelationshipMemories: ["This pair improves when B explicitly converts A's challenge into a controlled revision."],
      taskKeys: ["adversarial-synthesis"]
    });
    const result = withHistory?.results[0];
    expect(result).toBeDefined();
    expect(result?.freshPairScore).toBeGreaterThanOrEqual(Math.max(result?.individualAScore ?? 0, result?.individualBScore ?? 0));
    expect(result?.historyLift).not.toBeNull();
    expect(result?.historyLift ?? 0).toBeGreaterThan(0);

    const withoutHistory = await runPairCalibration({
      relationshipId: relationship.id,
      memberAId: a.id,
      memberBId: b.id,
      memberAUri: identityA.id,
      memberBUri: identityB.id,
      adapterA: new PairTestAdapter(identityA, "a"),
      adapterB: new PairTestAdapter(identityB, "b"),
      acceptedRelationshipMemories: [],
      taskKeys: ["adversarial-synthesis"]
    });
    expect(withoutHistory?.results[0]?.historyLift).toBeNull();

    const observed = await prisma.relationshipObservedCapability.findUnique({
      where: { relationshipId_key: { relationshipId: relationship.id, key: "adversarial_synthesis" } }
    });
    expect(observed).toBeTruthy();
    expect(observed?.calibrationCount).toBe(2);
  });
});
