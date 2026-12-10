import { ContractStatus, PresenceStatus, SessionState } from "@prisma/client";
import { prisma } from "@ccupid/database";
import { evaluateFirstSpark } from "@ccupid/observatory";
import { makeCRP } from "@ccupid/protocol";
import type { CCAdapter, CCInput } from "@ccupid/adapters";
import { adapterFor } from "./adapters";
import { appendLedger } from "./ledger";

export type RuntimeEvent = {
  type: "session.started" | "turn.delta" | "turn.committed" | "artifact.created" | "metric" | "session.completed" | "session.failed";
  data: Record<string, unknown>;
};
export type RuntimeEmitter = (event: RuntimeEvent) => void | Promise<void>;

function permissionMap(rows: Array<{ key: string; value: unknown }>) {
  return Object.fromEntries(rows.map(row => [row.key, row.value === true])) as Record<string, boolean>;
}

async function sendStreaming(adapter: CCAdapter, input: CCInput, sender: { id: string; name: string }, emit?: RuntimeEmitter) {
  if (adapter.sendStream) {
    return adapter.sendStream(input, async chunk => {
      if (chunk.type === "text") await emit?.({ type: "turn.delta", data: { senderId: sender.id, sender: sender.name, chunk: chunk.content } });
    });
  }
  const output = await adapter.send(input);
  if (output.message) await emit?.({ type: "turn.delta", data: { senderId: sender.id, sender: sender.name, chunk: output.message } });
  return output;
}

async function markPresence(ccId: string, adapter: CCAdapter) {
  const health = await adapter.healthCheck();
  await prisma.cCPresence.upsert({
    where: { ccId },
    update: { status: health.healthy ? PresenceStatus.ONLINE : PresenceStatus.OFFLINE, lastSeenAt: new Date(), latencyMs: health.latencyMs, detail: health.detail },
    create: { ccId, status: health.healthy ? PresenceStatus.ONLINE : PresenceStatus.OFFLINE, latencyMs: health.latencyMs, detail: health.detail }
  });
  if (!health.healthy) throw new Error("ADAPTER_UNAVAILABLE");
}

export async function runPersistedBuildDate(sessionId: string, emit?: RuntimeEmitter) {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: { relationship: { include: { members: { include: { cc: { include: { runtimeBinding: true, capabilities: true } } } } } } }
  });
  if (!session) throw new Error("SESSION_NOT_FOUND");
  const runnableStates: SessionState[] = [SessionState.CREATED, SessionState.READY, SessionState.WAITING];
  if (!runnableStates.includes(session.state)) {
    if (session.state === SessionState.COMPLETE) throw new Error("SESSION_ALREADY_COMPLETE");
    throw new Error("INVALID_SESSION_TRANSITION");
  }

  const contract = await prisma.contractVersion.findUnique({ where: { id: session.contractVersionId }, include: { permissions: true } });
  if (!contract || contract.status !== ContractStatus.ACCEPTED) throw new Error("NO_ACTIVE_CONTRACT");
  const permissions = permissionMap(contract.permissions);
  if (!permissions.conversation || !permissions.artifact_creation) throw new Error("PERMISSION_DENIED");

  const participants = session.relationship.members.map(member => member.cc);
  if (participants.length < 2) throw new Error("SESSION_PARTICIPANTS_MISSING");
  const explorerCC = participants.find(cc => cc.slug === "explorer")
    ?? participants.find(cc => cc.slug !== "builder")
    ?? participants[0];
  const builderCC = participants.find(cc => cc.slug === "builder" && cc.id !== explorerCC.id)
    ?? participants.find(cc => cc.id !== explorerCC.id)!;
  if (!builderCC || builderCC.id === explorerCC.id) throw new Error("SESSION_PARTICIPANTS_MISSING");
  const explorer = adapterFor(explorerCC);
  const builder = adapterFor(builderCC);

  await prisma.session.update({ where: { id: sessionId }, data: { state: SessionState.RUNNING, startedAt: new Date() } });
  await appendLedger({ relationshipId: session.relationshipId, eventType: "session.started", subjectId: sessionId, contractVersion: contract.version, payload: { mode: session.mode } });
  await emit?.({ type: "session.started", data: { sessionId, mode: session.mode, participants: [explorerCC.displayName, builderCC.displayName] } });

  const constraints = {
    externalActions: Boolean(permissions.external_actions),
    memoryWrite: Boolean(permissions.persistent_relationship_memory),
    artifactCreation: Boolean(permissions.artifact_creation)
  };

  try {
    await markPresence(explorerCC.id, explorer);
    await markPresence(builderCC.id, builder);
    await explorer.connect();
    await builder.connect();

    const first = await sendStreaming(explorer, {
      sessionId,
      systemContext: "Build Date: generate multiple possibilities before convergence. You are interacting with another CC under an explicit relationship contract.",
      messages: [],
      allowedTools: [],
      constraints
    }, { id: explorerCC.id, name: explorerCC.displayName }, emit);

    const outbound = makeCRP({
      sender: `cc://${explorerCC.slug}`,
      recipient: `cc://${builderCC.slug}`,
      relationshipId: `rel://${session.relationship.slug}`,
      sessionId: `session://${sessionId}`,
      type: "session.message",
      payload: { content: first.message ?? "" }
    });
    await prisma.sessionEvent.create({ data: { sessionId, type: "crp.session.message", payload: outbound as any } });
    const m1 = await prisma.sessionMessage.create({
      data: { sessionId, senderId: explorerCC.id, sequence: 1, content: { text: outbound.payload.content, crpMessageId: outbound.messageId } }
    });
    await emit?.({ type: "turn.committed", data: { id: m1.id, senderId: explorerCC.id, sender: explorerCC.displayName, content: outbound.payload.content, sequence: 1 } });

    const second = await sendStreaming(builder, {
      sessionId,
      systemContext: "Build Date: evaluate feasibility, add your own substantive contribution, and converge toward a concrete mini-spec. Return a useful joint result, not mere agreement.",
      messages: [{ role: "participant", participantId: outbound.sender, content: outbound.payload.content }],
      allowedTools: [],
      constraints
    }, { id: builderCC.id, name: builderCC.displayName }, emit);

    const reply = makeCRP({
      sender: `cc://${builderCC.slug}`,
      recipient: `cc://${explorerCC.slug}`,
      relationshipId: `rel://${session.relationship.slug}`,
      sessionId: `session://${sessionId}`,
      type: "session.message",
      payload: { content: second.message ?? "" }
    });
    await prisma.sessionEvent.create({ data: { sessionId, type: "crp.session.message", payload: reply as any } });
    const m2 = await prisma.sessionMessage.create({
      data: { sessionId, senderId: builderCC.id, sequence: 2, content: { text: reply.payload.content, crpMessageId: reply.messageId } }
    });
    await emit?.({ type: "turn.committed", data: { id: m2.id, senderId: builderCC.id, sender: builderCC.displayName, content: reply.payload.content, sequence: 2 } });

    const artifacts = [];
    const supplied = second.artifacts ?? [];
    if (supplied.length) {
      for (const item of supplied) {
        const artifact = await prisma.artifact.create({
          data: { sessionId, type: item.type, title: (item.content as any)?.title, content: item.content as object }
        });
        artifacts.push(artifact);
        await emit?.({ type: "artifact.created", data: { id: artifact.id, type: artifact.type, title: artifact.title, content: artifact.content as any } });
      }
    } else {
      const artifact = await prisma.artifact.create({
        data: {
          sessionId,
          type: "joint_build_note",
          title: "Joint Build Date Output",
          content: { proposal: first.message ?? "", synthesis: second.message ?? "", structured: false }
        }
      });
      artifacts.push(artifact);
      await emit?.({ type: "artifact.created", data: { id: artifact.id, type: artifact.type, title: artifact.title, content: artifact.content as any } });
    }

    const evaluation = evaluateFirstSpark(`session://${sessionId}`, [m1.id, m2.id], artifacts.map(artifact => artifact.id));
    const observation = await prisma.observation.create({
      data: {
        relationshipId: session.relationshipId,
        sessionId,
        type: "session_evaluation",
        value: { evaluator: evaluation.evaluator },
        confidence: Math.min(...evaluation.metrics.map(metric => metric.confidence)),
        evaluatorName: evaluation.evaluator.name,
        evaluatorVersion: evaluation.evaluator.version,
        evidence: evaluation.metrics.flatMap(metric => metric.evidence.map(ref => ({ type: ref.type, id: ref.id, ...(ref.excerptHash ? { excerptHash: ref.excerptHash } : {}) }))),
        metrics: { create: evaluation.metrics.map(metric => ({ key: metric.key, value: metric.value, confidence: metric.confidence })) }
      },
      include: { metrics: true }
    });

    for (const metric of evaluation.metrics) {
      await emit?.({ type: "metric", data: { key: metric.key, value: metric.value, confidence: metric.confidence, evidence: metric.evidence } });
    }

    const overall = evaluation.metrics.reduce((sum, metric) => sum + metric.value, 0) / evaluation.metrics.length;
    await prisma.compatibilityObservation.create({
      data: {
        relationshipId: session.relationshipId,
        dimensions: Object.fromEntries(evaluation.metrics.map(metric => [metric.key, metric.value])),
        overall,
        confidence: observation.confidence
      }
    });
    await prisma.session.update({ where: { id: sessionId }, data: { state: SessionState.COMPLETE, completedAt: new Date(), turnCount: 2 } });
    await prisma.relationship.update({ where: { id: session.relationshipId }, data: { state: "EXPLORATORY", interactionCount: { increment: 1 }, lastInteractionAt: new Date() } });
    await appendLedger({ relationshipId: session.relationshipId, eventType: "session.artifact", subjectId: sessionId, contractVersion: contract.version, payload: { count: artifacts.length } });
    await appendLedger({ relationshipId: session.relationshipId, eventType: "session.completed", subjectId: sessionId, contractVersion: contract.version, payload: { observationId: observation.id } });

    const result = {
      sessionId,
      state: "COMPLETE" as const,
      messages: [
        { id: m1.id, sender: explorerCC.displayName, content: first.message ?? "" },
        { id: m2.id, sender: builderCC.displayName, content: second.message ?? "" }
      ],
      artifacts,
      evaluation
    };
    await emit?.({ type: "session.completed", data: { sessionId, relationshipId: session.relationshipId, observationId: observation.id } });
    return result;
  } catch (error) {
    await prisma.session.update({ where: { id: sessionId }, data: { state: SessionState.FAILED, completedAt: new Date() } });
    await appendLedger({ relationshipId: session.relationshipId, eventType: "session.failed", subjectId: sessionId, contractVersion: contract.version, payload: { error: String(error) } });
    await emit?.({ type: "session.failed", data: { sessionId, error: error instanceof Error ? error.message : String(error) } });
    throw error;
  } finally {
    await explorer.disconnect();
    await builder.disconnect();
  }
}
