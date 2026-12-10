import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { RelayJobStatus, RelayResidentStatus } from "@prisma/client";
import { prisma } from "@ccupid/database";
import { z } from "zod";

export const RRP_VERSION = "RRP-0.1" as const;

export const RelayJobRequestSchema = z.object({
  sessionId: z.string().min(1),
  systemContext: z.string(),
  relationshipContext: z.string().optional(),
  messages: z.array(z.object({
    role: z.enum(["system", "participant", "tool"]),
    participantId: z.string().optional(),
    content: z.string()
  })),
  allowedTools: z.array(z.string()),
  constraints: z.object({
    externalActions: z.boolean(),
    memoryWrite: z.boolean(),
    artifactCreation: z.boolean()
  })
});

export const RelayOutputSchema = z.object({
  message: z.string().optional(),
  artifacts: z.array(z.object({ type: z.string(), content: z.unknown() })).optional(),
  requestedActions: z.array(z.object({ type: z.string(), payload: z.unknown() })).optional(),
  metadata: z.object({ latencyMs: z.number().optional(), tokenUsage: z.number().optional() })
});

export type RelayJobRequest = z.infer<typeof RelayJobRequestSchema>;
export type RelayOutput = z.infer<typeof RelayOutputSchema>;

export type RelayLease = {
  jobId: string;
  leaseToken: string;
  leaseExpiresAt: string;
  request: RelayJobRequest;
};

function hashLeaseToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function leaseToken() {
  return `rrp_${randomBytes(32).toString("base64url")}`;
}

function constantTimeHashMatch(storedHex: string, suppliedToken: string) {
  const suppliedHex = hashLeaseToken(suppliedToken);
  const a = Buffer.from(storedHex, "hex");
  const b = Buffer.from(suppliedHex, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function upsertRelayHeartbeat(input: {
  ccId: string;
  residentId: string;
  machineLabel?: string;
  adapterType?: string;
  model?: string;
  healthy: boolean;
  latencyMs?: number;
  detail?: string;
}) {
  const now = new Date();
  const residentStatus = input.healthy ? RelayResidentStatus.ONLINE : RelayResidentStatus.DEGRADED;
  const presenceStatus = input.healthy ? "ONLINE" : "DEGRADED";
  const resident = await prisma.relayResident.upsert({
    where: { ccId: input.ccId },
    update: {
      residentId: input.residentId,
      machineLabel: input.machineLabel,
      protocolVersion: RRP_VERSION,
      status: residentStatus,
      adapterType: input.adapterType,
      model: input.model,
      lastHeartbeatAt: now,
      latencyMs: input.latencyMs,
      detail: input.detail
    },
    create: {
      ccId: input.ccId,
      residentId: input.residentId,
      machineLabel: input.machineLabel,
      protocolVersion: RRP_VERSION,
      status: residentStatus,
      adapterType: input.adapterType,
      model: input.model,
      lastHeartbeatAt: now,
      latencyMs: input.latencyMs,
      detail: input.detail
    }
  });
  await prisma.cCPresence.upsert({
    where: { ccId: input.ccId },
    update: { status: presenceStatus, lastSeenAt: now, latencyMs: input.latencyMs, detail: `Resident relay: ${input.detail ?? (input.healthy ? "healthy" : "degraded")}` },
    create: { ccId: input.ccId, status: presenceStatus, lastSeenAt: now, latencyMs: input.latencyMs, detail: `Resident relay: ${input.detail ?? (input.healthy ? "healthy" : "degraded")}` }
  });
  return resident;
}

export async function enqueueRelayJob(input: { ccId: string; sessionId?: string; request: unknown }) {
  const request = RelayJobRequestSchema.parse(input.request);
  return prisma.relayJob.create({
    data: { ccId: input.ccId, sessionId: input.sessionId, request: request as object }
  });
}

async function recycleExpiredLeases(ccId: string) {
  const now = new Date();
  // A lease that expired before execution started can be safely reclaimed. Once
  // streaming began, replaying the same job could splice two attempts into one
  // live turn, so a RUNNING expiry fails closed instead.
  await prisma.relayJob.updateMany({
    where: { ccId, status: RelayJobStatus.RUNNING, leaseExpiresAt: { lt: now } },
    data: {
      status: RelayJobStatus.FAILED,
      error: "RELAY_LEASE_EXPIRED_DURING_RUN",
      completedAt: now,
      leaseTokenHash: null,
      leaseExpiresAt: null
    }
  });
  await prisma.relayJob.updateMany({
    where: { ccId, status: RelayJobStatus.LEASED, leaseExpiresAt: { lt: now } },
    data: {
      status: RelayJobStatus.QUEUED,
      leaseTokenHash: null,
      leaseExpiresAt: null,
      leasedAt: null
    }
  });
}

export async function leaseNextRelayJob(ccId: string, leaseSeconds = 45): Promise<RelayLease | null> {
  await recycleExpiredLeases(ccId);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const candidate = await prisma.relayJob.findFirst({
      where: { ccId, status: RelayJobStatus.QUEUED },
      orderBy: { createdAt: "asc" }
    });
    if (!candidate) {
      await prisma.relayResident.updateMany({ where: { ccId }, data: { lastPollAt: new Date() } });
      return null;
    }
    const token = leaseToken();
    const expires = new Date(Date.now() + leaseSeconds * 1000);
    const claimed = await prisma.relayJob.updateMany({
      where: { id: candidate.id, ccId, status: RelayJobStatus.QUEUED },
      data: {
        status: RelayJobStatus.LEASED,
        leaseTokenHash: hashLeaseToken(token),
        leaseExpiresAt: expires,
        leasedAt: new Date(),
        attempts: { increment: 1 }
      }
    });
    if (claimed.count === 1) {
      await prisma.relayResident.updateMany({ where: { ccId }, data: { lastPollAt: new Date() } });
      return {
        jobId: candidate.id,
        leaseToken: token,
        leaseExpiresAt: expires.toISOString(),
        request: RelayJobRequestSchema.parse(candidate.request)
      };
    }
  }
  return null;
}

async function assertRelayLease(jobId: string, ccId: string, token: string) {
  const job = await prisma.relayJob.findUnique({ where: { id: jobId } });
  if (!job) throw new Error("RELAY_JOB_NOT_FOUND");
  if (job.ccId !== ccId) throw new Error("RELAY_JOB_TARGET_MISMATCH");
  if (!job.leaseTokenHash || !token || !constantTimeHashMatch(job.leaseTokenHash, token)) throw new Error("RELAY_LEASE_INVALID");
  if (!job.leaseExpiresAt || job.leaseExpiresAt.getTime() <= Date.now()) throw new Error("RELAY_LEASE_EXPIRED");
  if (job.status !== RelayJobStatus.LEASED && job.status !== RelayJobStatus.RUNNING) throw new Error("RELAY_JOB_NOT_ACTIVE");
  return job;
}

export async function renewRelayLease(input: { jobId: string; ccId: string; leaseToken: string; leaseSeconds?: number }) {
  await assertRelayLease(input.jobId, input.ccId, input.leaseToken);
  const expires = new Date(Date.now() + (input.leaseSeconds ?? 45) * 1000);
  await prisma.relayJob.update({ where: { id: input.jobId }, data: { leaseExpiresAt: expires } });
  return { leaseExpiresAt: expires.toISOString() };
}

export async function appendRelayEvent(input: {
  jobId: string;
  ccId: string;
  leaseToken: string;
  sequence: number;
  type: string;
  payload: unknown;
}) {
  const activeJob = await assertRelayLease(input.jobId, input.ccId, input.leaseToken);
  const event = await prisma.relayJobEvent.create({
    data: {
      jobId: input.jobId,
      sequence: input.sequence,
      type: input.type,
      payload: (input.payload ?? {}) as object
    }
  });
  await prisma.relayJob.update({
    where: { id: input.jobId },
    data: { status: RelayJobStatus.RUNNING, startedAt: activeJob.startedAt ?? new Date() }
  });
  return event;
}

export async function completeRelayJob(input: {
  jobId: string;
  ccId: string;
  leaseToken: string;
  result: unknown;
}) {
  await assertRelayLease(input.jobId, input.ccId, input.leaseToken);
  const result = RelayOutputSchema.parse(input.result);
  return prisma.relayJob.update({
    where: { id: input.jobId },
    data: {
      status: RelayJobStatus.COMPLETE,
      result: result as object,
      completedAt: new Date(),
      leaseTokenHash: null,
      leaseExpiresAt: null
    }
  });
}

export async function failRelayJob(input: {
  jobId: string;
  ccId: string;
  leaseToken: string;
  error: string;
}) {
  await assertRelayLease(input.jobId, input.ccId, input.leaseToken);
  return prisma.relayJob.update({
    where: { id: input.jobId },
    data: {
      status: RelayJobStatus.FAILED,
      error: input.error.slice(0, 4000),
      completedAt: new Date(),
      leaseTokenHash: null,
      leaseExpiresAt: null
    }
  });
}

export async function relayJobSnapshot(jobId: string, afterSequence = 0) {
  let job = await prisma.relayJob.findUnique({
    where: { id: jobId },
    include: {
      events: { where: { sequence: { gt: afterSequence } }, orderBy: { sequence: "asc" } }
    }
  });
  if (!job) throw new Error("RELAY_JOB_NOT_FOUND");
  if (job.leaseExpiresAt && job.leaseExpiresAt.getTime() <= Date.now()) {
    if (job.status === RelayJobStatus.RUNNING) {
      await prisma.relayJob.update({
        where: { id: job.id },
        data: { status: RelayJobStatus.FAILED, error: "RELAY_LEASE_EXPIRED_DURING_RUN", completedAt: new Date(), leaseTokenHash: null, leaseExpiresAt: null }
      });
    } else if (job.status === RelayJobStatus.LEASED) {
      await prisma.relayJob.update({
        where: { id: job.id },
        data: { status: RelayJobStatus.QUEUED, leaseTokenHash: null, leaseExpiresAt: null, leasedAt: null }
      });
    }
    job = await prisma.relayJob.findUnique({
      where: { id: jobId },
      include: { events: { where: { sequence: { gt: afterSequence } }, orderBy: { sequence: "asc" } } }
    });
    if (!job) throw new Error("RELAY_JOB_NOT_FOUND");
  }
  return job;
}

export async function cancelRelayJob(jobId: string, error = "RELAY_JOB_CANCELLED") {
  return prisma.relayJob.updateMany({
    where: { id: jobId, status: { in: [RelayJobStatus.QUEUED, RelayJobStatus.LEASED, RelayJobStatus.RUNNING] } },
    data: { status: RelayJobStatus.CANCELLED, error, completedAt: new Date(), leaseTokenHash: null, leaseExpiresAt: null }
  });
}
