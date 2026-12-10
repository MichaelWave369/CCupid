import type { CCAdapter } from "@ccupid/adapters";
import type { AcceptedContract } from "@ccupid/contracts";
import { authorize } from "@ccupid/contracts";
import { RelationshipLedger } from "@ccupid/ledger";
import { evaluateFirstSpark } from "@ccupid/observatory";

export interface FirstSparkSessionResult {
  state: "complete";
  messages: Array<{ id: string; senderId: string; content: string }>;
  artifacts: Array<{ id: string; type: string; content: unknown }>;
  evaluation: ReturnType<typeof evaluateFirstSpark>;
}

export async function runBuildDate(args: {
  relationshipId: string;
  sessionId: string;
  contract: AcceptedContract | undefined;
  explorer: CCAdapter;
  builder: CCAdapter;
  ledger: RelationshipLedger;
}): Promise<FirstSparkSessionResult> {
  authorize(args.contract, "conversation");
  authorize(args.contract, "artifact_creation");

  args.ledger.append({ relationshipId: args.relationshipId, eventType: "session.started", payload: { sessionId: args.sessionId } });

  const constraints = {
    externalActions: Boolean(args.contract?.permissions.external_actions),
    memoryWrite: Boolean(args.contract?.permissions.persistent_relationship_memory),
    artifactCreation: Boolean(args.contract?.permissions.artifact_creation)
  };

  const explorerOutput = await args.explorer.send({
    sessionId: args.sessionId,
    systemContext: "Build Date: generate possibilities before convergence.",
    messages: [], allowedTools: [], constraints
  });

  const m1 = { id: "message://1", senderId: "cc://explorer", content: explorerOutput.message ?? "" };
  const builderOutput = await args.builder.send({
    sessionId: args.sessionId,
    systemContext: "Build Date: converge toward a concrete mini-spec.",
    messages: [{ role: "participant", participantId: m1.senderId, content: m1.content }],
    allowedTools: [], constraints
  });
  const m2 = { id: "message://2", senderId: "cc://builder", content: builderOutput.message ?? "" };
  const artifacts = (builderOutput.artifacts ?? []).map((a, i) => ({ id: `artifact://${i + 1}`, ...a }));

  args.ledger.append({ relationshipId: args.relationshipId, eventType: "session.artifact", payload: { sessionId: args.sessionId, count: artifacts.length } });
  args.ledger.append({ relationshipId: args.relationshipId, eventType: "session.completed", payload: { sessionId: args.sessionId } });

  return {
    state: "complete",
    messages: [m1, m2],
    artifacts,
    evaluation: evaluateFirstSpark(args.sessionId, [m1.id, m2.id], artifacts.map(a => a.id))
  };
}
