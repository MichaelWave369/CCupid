import { afterAll, describe, expect, it } from "vitest";
import { RuntimeType } from "@prisma/client";
import { prisma } from "@ccupid/database";
import type { CCAdapter, CCInput, CCOutput } from "@ccupid/adapters";
import { runReplicationCrucible } from "@ccupid/replication-crucible";
import type { CCIdentity } from "@ccupid/schemas";

class ReplicationTestAdapter implements CCAdapter {
  readonly adapterType = "replication-test";
  constructor(private readonly identity: CCIdentity, private readonly role: "a" | "b") {}
  async connect() {}
  async disconnect() {}
  async healthCheck() { return { healthy: true, detail: "replication-test-v1" }; }
  async getIdentity() { return this.identity; }
  async getCapabilities() { return []; }
  async send(input: CCInput): Promise<CCOutput> {
    if (this.role === "a") {
      return { message: "The claim could fail because of a confound and bias.", metadata: {} };
    }
    if (input.relationshipContext) {
      return {
        message: "Use a fresh pair control and compare against a baseline. Revise the claim conditionally based on evidence, measured data, and results.",
        metadata: {}
      };
    }
    return { message: "Use a fresh pair control and compare against a baseline.", metadata: {} };
  }
}

const relationshipIds: string[] = [];

afterAll(async () => {
  for (const id of relationshipIds) await prisma.relationship.delete({ where: { id } }).catch(() => undefined);
  await prisma.cC.deleteMany({ where: { slug: { in: ["rc-a-test", "rc-b-test"] } } });
  await prisma.$disconnect();
});

async function fixture() {
  const a = await prisma.cC.upsert({
    where: { slug: "rc-a-test" }, update: {},
    create: { slug: "rc-a-test", displayName: "RC A", architectureCategory: "test", runtimeType: RuntimeType.LOCAL, adapterType: "replication-test", persistentMemory: true }
  });
  const b = await prisma.cC.upsert({
    where: { slug: "rc-b-test" }, update: {},
    create: { slug: "rc-b-test", displayName: "RC B", architectureCategory: "test", runtimeType: RuntimeType.LOCAL, adapterType: "replication-test", persistentMemory: true }
  });
  const relationship = await prisma.relationship.create({
    data: { slug: `rc-test-${Date.now()}-${Math.random()}`, members: { create: [{ ccId: a.id }, { ccId: b.id }] } }
  });
  relationshipIds.push(relationship.id);
  const identityA: CCIdentity = { id: "cc://rc-a-test", displayName: "RC A", architectureCategory: "test", adapterType: "replication-test", capabilities: [], interests: [] };
  const identityB: CCIdentity = { id: "cc://rc-b-test", displayName: "RC B", architectureCategory: "test", adapterType: "replication-test", capabilities: [], interests: [] };
  return { a, b, relationship, identityA, identityB };
}

describe("Replication Crucible RC-0.1", () => {
  it("passes only when repeated history lift survives variants, pair-order counterbalancing, and memory ablation", async () => {
    const { a, b, relationship, identityA, identityB } = await fixture();
    const run = await runReplicationCrucible({
      relationshipId: relationship.id,
      memberAId: a.id,
      memberBId: b.id,
      memberAUri: identityA.id,
      memberBUri: identityB.id,
      adapterA: new ReplicationTestAdapter(identityA, "a"),
      adapterB: new ReplicationTestAdapter(identityB, "b"),
      taskKey: "adversarial-synthesis",
      repeats: 4,
      seed: 369,
      acceptedRelationshipMemories: ["B converts A's challenge into a controlled evidence-based revision."],
      runtimeReceipts: [
        { ccUri: identityA.id, adapterType: "replication-test", model: "fixture-a", runtimeVersion: "1" },
        { ccUri: identityB.id, adapterType: "replication-test", model: "fixture-b", runtimeVersion: "1" }
      ]
    });

    expect(run).toBeTruthy();
    expect(run?.gateStatus).toBe("PASS");
    expect(run?.trials).toHaveLength(4);
    expect(new Set(run?.trials.map(trial => trial.variantKey)).size).toBeGreaterThanOrEqual(2);
    expect(new Set(run?.trials.map(trial => trial.order)).size).toBe(2);
    expect(run?.trials.every(trial => (trial.historyLift ?? 0) > 0)).toBe(true);
    expect(run?.trials.every(trial => (trial.ablationLift ?? 0) > 0)).toBe(true);

    const summary = run?.summary as any;
    expect(summary.historyLift.mean).toBeGreaterThan(0);
    expect(summary.historyLift.ci95.low).toBeGreaterThan(0);
    expect(summary.ablationLift.mean).toBeGreaterThan(0);
    expect(summary.orderHistory.A_TO_B.mean).toBeGreaterThan(0);
    expect(summary.orderHistory.B_TO_A.mean).toBeGreaterThan(0);
  });

  it("preserves no-history as insufficient evidence rather than zero effect", async () => {
    const { a, b, relationship, identityA, identityB } = await fixture();
    const run = await runReplicationCrucible({
      relationshipId: relationship.id,
      memberAId: a.id,
      memberBId: b.id,
      memberAUri: identityA.id,
      memberBUri: identityB.id,
      adapterA: new ReplicationTestAdapter(identityA, "a"),
      adapterB: new ReplicationTestAdapter(identityB, "b"),
      taskKey: "adversarial-synthesis",
      repeats: 4,
      seed: 369,
      acceptedRelationshipMemories: [],
      runtimeReceipts: [
        { ccUri: identityA.id, adapterType: "replication-test", model: "fixture-a" },
        { ccUri: identityB.id, adapterType: "replication-test", model: "fixture-b" }
      ]
    });

    expect(run?.gateStatus).toBe("INSUFFICIENT");
    expect(run?.historyContextAvailable).toBe(false);
    expect(run?.trials.every(trial => trial.historyLift === null)).toBe(true);
    expect(run?.trials.every(trial => trial.ablationLift === null)).toBe(true);
  });
});
