import { RelayJobStatus } from "@prisma/client";
import type { CCAdapter, CCInput, CCOutput, CCStreamChunk } from "@ccupid/adapters";
import type { CCIdentity } from "@ccupid/schemas";
import { cancelRelayJob, enqueueRelayJob, relayJobSnapshot, RelayOutputSchema, RRP_VERSION } from "@ccupid/relay";
import { prisma } from "@ccupid/database";

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export class RelayBackedAdapter implements CCAdapter {
  readonly adapterType = "resident-relay";
  constructor(private readonly identity: CCIdentity, private readonly ccId: string) {}

  async connect() {
    const health = await this.healthCheck();
    if (!health.healthy) throw new Error("RELAY_RESIDENT_OFFLINE");
  }
  async disconnect() {}
  async getIdentity() { return this.identity; }
  async getCapabilities() { return this.identity.capabilities; }

  async healthCheck() {
    const resident = await prisma.relayResident.findUnique({ where: { ccId: this.ccId } });
    const heartbeatAge = resident?.lastHeartbeatAt ? Date.now() - resident.lastHeartbeatAt.getTime() : Infinity;
    const healthy = Boolean(resident && resident.status === "ONLINE" && heartbeatAge < 45_000);
    return {
      healthy,
      latencyMs: resident?.latencyMs ?? undefined,
      detail: healthy ? `${RRP_VERSION} resident ${resident?.residentId}` : "Resident relay heartbeat is stale or offline"
    };
  }

  async send(input: CCInput): Promise<CCOutput> {
    return this.sendStream(input, () => undefined);
  }

  async sendStream(input: CCInput, onChunk: (chunk: CCStreamChunk) => void | Promise<void>): Promise<CCOutput> {
    const timeoutMs = Number(process.env.CCUPID_RELAY_JOB_TIMEOUT_MS ?? 120_000);
    const pollMs = Number(process.env.CCUPID_RELAY_SERVER_POLL_MS ?? 100);
    const job = await enqueueRelayJob({ ccId: this.ccId, sessionId: input.sessionId.replace(/^session:\/\//, ""), request: input });
    const started = Date.now();
    let sequence = 0;
    try {
      while (Date.now() - started < timeoutMs) {
        const snapshot = await relayJobSnapshot(job.id, sequence);
        for (const event of snapshot.events) {
          sequence = Math.max(sequence, event.sequence);
          if (event.type === "turn.delta") {
            const payload = event.payload as { content?: string };
            if (payload.content) await onChunk({ type: "text", content: payload.content });
          }
        }
        if (snapshot.status === RelayJobStatus.COMPLETE) {
          const output = RelayOutputSchema.parse(snapshot.result);
          return { ...output, artifacts: output.artifacts?.map(({ type, content }) => ({ type, content })), requestedActions: output.requestedActions?.map(({ type, payload }) => ({ type, payload })) };
        }
        if (snapshot.status === RelayJobStatus.FAILED || snapshot.status === RelayJobStatus.EXPIRED || snapshot.status === RelayJobStatus.CANCELLED) {
          throw new Error(snapshot.error || "RELAY_JOB_FAILED");
        }
        await sleep(pollMs);
      }
      await cancelRelayJob(job.id, "RELAY_JOB_TIMEOUT");
      throw new Error("RELAY_JOB_TIMEOUT");
    } catch (error) {
      if (error instanceof Error && error.message !== "RELAY_JOB_TIMEOUT") {
        await cancelRelayJob(job.id, error.message).catch(() => undefined);
      }
      throw error;
    }
  }
}
