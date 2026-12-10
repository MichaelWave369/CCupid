import { describe, expect, it } from "vitest";
import { authorize, defaultPermissions, type AcceptedContract } from "@ccupid/contracts";
import { RelationshipLedger } from "@ccupid/ledger";
import { transitionRelationship } from "@ccupid/relationships";

const relationshipId = "rel://a-b";

function contract(overrides: Partial<AcceptedContract["permissions"]> = {}): AcceptedContract {
  return {
    relationshipId,
    version: 1,
    status: "accepted",
    permissions: { ...defaultPermissions, ...overrides }
  };
}

describe("governance invariants", () => {
  it("rejects actions with no accepted contract", () => {
    expect(() => authorize(undefined, "conversation")).toThrow("NO_ACTIVE_CONTRACT");
  });

  it("rejects denied permissions", () => {
    expect(() => authorize(contract({ conversation: true }), "external_actions")).toThrow("PERMISSION_DENIED");
  });

  it("rejects illegal relationship promotion", () => {
    expect(() => transitionRelationship("matched", "persistent")).toThrow("INVALID_RELATIONSHIP_TRANSITION");
  });

  it("detects ledger tampering", () => {
    const ledger = new RelationshipLedger();
    ledger.append({ relationshipId, eventType: "match.created", payload: { ok: true } });
    expect(ledger.verify()).toBe(true);
    const entries = ledger.all() as any;
    entries[0].payload.ok = false;
    expect(ledger.verify()).toBe(false);
  });
});

import { RelationshipMemoryStore } from "@ccupid/memory";

describe("relationship memory isolation", () => {
  it("blocks reading a memory through the wrong relationship", () => {
    const store = new RelationshipMemoryStore();
    const memory = store.propose({
      relationshipId: "rel://a-b", proposerId: "cc://a", claim: "A-B memory", confidence: 0.8,
      evidenceIds: ["session://1"]
    });
    expect(() => store.get(memory.id, "rel://a-c")).toThrow("PERMISSION_DENIED");
  });

  it("requires evidence before relationship memory is proposed", () => {
    const store = new RelationshipMemoryStore();
    expect(() => store.propose({
      relationshipId: "rel://a-b", proposerId: "cc://a", claim: "unsupported", confidence: 0.2,
      evidenceIds: []
    })).toThrow("MEMORY_EVIDENCE_REQUIRED");
  });
});
