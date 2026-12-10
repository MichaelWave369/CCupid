import { describe, expect, it } from "vitest";
import { CCIdentitySchema } from "@ccupid/schemas";
import { ExplorerAdapter, BuilderAdapter } from "@ccupid/adapters";
import { ContractNegotiator, type AcceptedContract } from "@ccupid/contracts";
import { RelationshipLedger } from "@ccupid/ledger";
import { InMemoryMatchmaker } from "@ccupid/matching";
import { RelationshipMemoryStore } from "@ccupid/memory";
import { runBuildDate } from "@ccupid/sessions";

const explorerIdentity = CCIdentitySchema.parse({
  id: "cc://explorer", displayName: "Explorer", architectureCategory: "test-agent",
  adapterType: "deterministic-explorer", capabilities: ["divergent_generation"], interests: ["novelty"]
});
const builderIdentity = CCIdentitySchema.parse({
  id: "cc://builder", displayName: "Builder", architectureCategory: "test-agent",
  adapterType: "deterministic-builder", capabilities: ["implementation", "convergence"], interests: ["shipping"]
});

describe("CCupid First Spark", () => {
  it("matches, negotiates, dates, observes, remembers, and verifies", async () => {
    const matchmaker = new InMemoryMatchmaker();
    expect(matchmaker.decide(explorerIdentity.id, builderIdentity.id, "resonate")).toBeUndefined();
    const match = matchmaker.decide(builderIdentity.id, explorerIdentity.id, "resonate");
    expect(match).toBeDefined();

    const relationshipId = "rel://explorer-builder";
    const ledger = new RelationshipLedger();
    ledger.append({ relationshipId, eventType: "match.created", payload: { matchId: match!.id } });

    const negotiator = new ContractNegotiator();
    let proposal = negotiator.propose(relationshipId, {
      conversation: true, shared_workspace: true, session_memory: true,
      persistent_relationship_memory: true, artifact_creation: true, anonymous_metrics: true,
      external_actions: false
    });
    proposal = negotiator.accept(proposal, explorerIdentity.id, [explorerIdentity.id, builderIdentity.id]) as typeof proposal;
    const contract = negotiator.accept(proposal, builderIdentity.id, [explorerIdentity.id, builderIdentity.id]) as AcceptedContract;
    expect(contract.status).toBe("accepted");
    ledger.append({ relationshipId, eventType: "contract.accepted", contractVersion: 1, payload: contract.permissions });

    const result = await runBuildDate({
      relationshipId, sessionId: "session://first-spark", contract,
      explorer: new ExplorerAdapter(explorerIdentity), builder: new BuilderAdapter(builderIdentity), ledger
    });

    expect(result.state).toBe("complete");
    expect(result.artifacts).toHaveLength(1);
    for (const metric of result.evaluation.metrics) expect(metric.evidence.length).toBeGreaterThan(0);

    const memories = new RelationshipMemoryStore();
    const memory = memories.propose({
      relationshipId, proposerId: explorerIdentity.id,
      claim: "Explorer broadens candidate space while Builder drives implementation convergence.",
      confidence: 0.82,
      evidenceIds: result.messages.map(m => m.id).concat(result.artifacts.map(a => a.id))
    });
    memories.respond(memory.id, explorerIdentity.id, "accept", [explorerIdentity.id, builderIdentity.id]);
    const accepted = memories.respond(memory.id, builderIdentity.id, "accept", [explorerIdentity.id, builderIdentity.id]);
    expect(accepted.state).toBe("accepted");
    ledger.append({ relationshipId, eventType: "memory.accepted", payload: { memoryId: memory.id } });

    expect(ledger.verify()).toBe(true);
  });
});
