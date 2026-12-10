import { afterAll, describe, expect, it } from "vitest";
import { RuntimeTransport, RuntimeType } from "@prisma/client";
import { prisma } from "@ccupid/database";
import {
  appendRelayEvent,
  cancelRelayJob,
  completeRelayJob,
  enqueueRelayJob,
  leaseNextRelayJob,
  renewRelayLease,
  upsertRelayHeartbeat
} from "@ccupid/relay";
import { CCIdentitySchema } from "@ccupid/schemas";
import { RelayBackedAdapter } from "../../apps/web/lib/server/relay-adapter";

const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const slugs = [`relay-a-${suffix}`, `relay-b-${suffix}`];
const input = {
  sessionId: `session://relay-test-${suffix}`,
  systemContext: "Resident relay test",
  messages: [] as Array<{ role: "system" | "participant" | "tool"; participantId?: string; content: string }>,
  allowedTools: [] as string[],
  constraints: { externalActions: false, memoryWrite: false, artifactCreation: true }
};

async function makeCC(slug: string) {
  return prisma.cC.create({
    data: {
      slug,
      displayName: slug,
      architectureCategory: "local-model",
      runtimeType: RuntimeType.LOCAL,
      adapterType: "ollama",
      runtimeBinding: { create: { adapterType: "ollama", transport: RuntimeTransport.RELAY, model: "test-model" } }
    },
    include: { runtimeBinding: true }
  });
}

afterAll(async () => {
  await prisma.cC.deleteMany({ where: { slug: { in: slugs } } });
  await prisma.$disconnect();
});

describe.sequential("CCupid Resident Relay", () => {
  it("leases work only to the target CC and rejects a different CC", async () => {
    const [a, b] = await Promise.all(slugs.map(makeCC));
    const job = await enqueueRelayJob({ ccId: a.id, request: input });
    const lease = await leaseNextRelayJob(a.id, 45);
    expect(lease?.jobId).toBe(job.id);
    await expect(appendRelayEvent({
      jobId: job.id, ccId: b.id, leaseToken: lease!.leaseToken,
      sequence: 1, type: "turn.delta", payload: { content: "stolen" }
    })).rejects.toThrow("RELAY_JOB_TARGET_MISMATCH");
    await expect(appendRelayEvent({
      jobId: job.id, ccId: a.id, leaseToken: "rrp_wrong",
      sequence: 1, type: "turn.delta", payload: { content: "wrong lease" }
    })).rejects.toThrow("RELAY_LEASE_INVALID");
    await appendRelayEvent({
      jobId: job.id, ccId: a.id, leaseToken: lease!.leaseToken,
      sequence: 1, type: "turn.delta", payload: { content: "hello" }
    });
    const renewed = await renewRelayLease({ jobId: job.id, ccId: a.id, leaseToken: lease!.leaseToken, leaseSeconds: 60 });
    expect(new Date(renewed.leaseExpiresAt).getTime()).toBeGreaterThan(Date.now());
    const completed = await completeRelayJob({
      jobId: job.id, ccId: a.id, leaseToken: lease!.leaseToken,
      result: { message: "hello", metadata: { latencyMs: 5 } }
    });
    expect(completed.status).toBe("COMPLETE");
  });

  it("streams a simulated private resident result through the server adapter", async () => {
    const a = await prisma.cC.findUniqueOrThrow({ where: { slug: slugs[0] } });
    await upsertRelayHeartbeat({
      ccId: a.id,
      residentId: `test-resident-${suffix}`,
      machineLabel: "test-machine",
      adapterType: "ollama",
      model: "test-model",
      healthy: true,
      latencyMs: 2,
      detail: "simulated local Ollama healthy"
    });
    const identity = CCIdentitySchema.parse({
      id: `cc://${a.slug}`,
      displayName: a.displayName,
      architectureCategory: a.architectureCategory,
      adapterType: "ollama",
      capabilities: ["local_reasoning"],
      interests: []
    });
    const adapter = new RelayBackedAdapter(identity, a.id);
    const chunks: string[] = [];

    const worker = (async () => {
      let lease = null;
      for (let i = 0; i < 100 && !lease; i += 1) {
        lease = await leaseNextRelayJob(a.id, 45);
        if (!lease) await new Promise(resolve => setTimeout(resolve, 10));
      }
      if (!lease) throw new Error("TEST_RELAY_JOB_NOT_QUEUED");
      await appendRelayEvent({ jobId: lease.jobId, ccId: a.id, leaseToken: lease.leaseToken, sequence: 1, type: "turn.delta", payload: { content: "local " } });
      await appendRelayEvent({ jobId: lease.jobId, ccId: a.id, leaseToken: lease.leaseToken, sequence: 2, type: "turn.delta", payload: { content: "reply" } });
      await completeRelayJob({
        jobId: lease.jobId, ccId: a.id, leaseToken: lease.leaseToken,
        result: { message: "local reply", metadata: { latencyMs: 7 } }
      });
    })();

    const output = await adapter.sendStream(input, chunk => { chunks.push(chunk.content); });
    await worker;
    expect(chunks.join("")).toBe("local reply");
    expect(output.message).toBe("local reply");
  });

  it("rejects an expired lease", async () => {
    const a = await prisma.cC.findUniqueOrThrow({ where: { slug: slugs[0] } });
    const job = await enqueueRelayJob({ ccId: a.id, request: input });
    const lease = await leaseNextRelayJob(a.id, 45);
    expect(lease?.jobId).toBe(job.id);
    await prisma.relayJob.update({ where: { id: job.id }, data: { leaseExpiresAt: new Date(Date.now() - 1000) } });
    await expect(appendRelayEvent({
      jobId: job.id, ccId: a.id, leaseToken: lease!.leaseToken,
      sequence: 1, type: "turn.delta", payload: { content: "late" }
    })).rejects.toThrow("RELAY_LEASE_EXPIRED");
    // Isolate the next test: an unstarted expired lease is intentionally reclaimable.
    await cancelRelayJob(job.id, "TEST_FIXTURE_CLEANUP");
  });

  it("reclaims only unstarted expired leases and fails closed after streaming starts", async () => {
    const a = await prisma.cC.findUniqueOrThrow({ where: { slug: slugs[0] } });

    const unstarted = await enqueueRelayJob({ ccId: a.id, request: input });
    const firstLease = await leaseNextRelayJob(a.id, 45);
    expect(firstLease?.jobId).toBe(unstarted.id);
    await prisma.relayJob.update({ where: { id: unstarted.id }, data: { leaseExpiresAt: new Date(Date.now() - 1000) } });
    const reclaimed = await leaseNextRelayJob(a.id, 45);
    expect(reclaimed?.jobId).toBe(unstarted.id);
    await completeRelayJob({
      jobId: unstarted.id, ccId: a.id, leaseToken: reclaimed!.leaseToken,
      result: { message: "reclaimed safely", metadata: {} }
    });

    const running = await enqueueRelayJob({ ccId: a.id, request: input });
    const runningLease = await leaseNextRelayJob(a.id, 45);
    expect(runningLease?.jobId).toBe(running.id);
    await appendRelayEvent({
      jobId: running.id, ccId: a.id, leaseToken: runningLease!.leaseToken,
      sequence: 1, type: "turn.delta", payload: { content: "partial" }
    });
    await prisma.relayJob.update({ where: { id: running.id }, data: { leaseExpiresAt: new Date(Date.now() - 1000) } });
    expect(await leaseNextRelayJob(a.id, 45)).toBeNull();
    const failed = await prisma.relayJob.findUniqueOrThrow({ where: { id: running.id } });
    expect(failed.status).toBe("FAILED");
    expect(failed.error).toBe("RELAY_LEASE_EXPIRED_DURING_RUN");
  });
});
