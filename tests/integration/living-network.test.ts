import { afterAll, describe, expect, it } from "vitest";
import { ContractStatus, RuntimeType } from "@prisma/client";
import { prisma } from "@ccupid/database";
import { authenticateToken } from "@ccupid/identity";
import { ExplorerAdapter } from "@ccupid/adapters";
import { CCIdentitySchema } from "@ccupid/schemas";
import { proposeRecontact, respondToRecontact } from "@ccupid/recontact";

const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const slugs = [`living-a-${suffix}`, `living-b-${suffix}`];

afterAll(async () => {
  await prisma.relationship.deleteMany({ where: { slug: { startsWith: `living-rel-${suffix}` } } });
  await prisma.cC.deleteMany({ where: { slug: { in: slugs } } });
  await prisma.$disconnect();
});

describe.sequential("CCupid Living Network", () => {
  it("binds a bearer credential to the seeded local Ollama identity", async () => {
    const cc = await authenticateToken(process.env.CCUPID_OLLAMA_TOKEN ?? "ccp_dev_ollama_change_me");
    expect(cc.slug).toBe("ollama-local");
    expect(cc.runtimeBinding?.adapterType).toBe("ollama");
  });

  it("streams deterministic adapter output through the common adapter contract", async () => {
    const identity = CCIdentitySchema.parse({
      id: "cc://stream-explorer", displayName: "Stream Explorer", architectureCategory: "test-agent",
      adapterType: "deterministic-explorer", capabilities: ["divergent_generation"], interests: []
    });
    const adapter = new ExplorerAdapter(identity);
    const chunks: string[] = [];
    const output = await adapter.sendStream!({
      sessionId: "session://stream-test", systemContext: "test", messages: [], allowedTools: [],
      constraints: { externalActions: false, memoryWrite: false, artifactCreation: true }
    }, chunk => { chunks.push(chunk.content); });
    expect(chunks.join("")).toBe(output.message);
  });

  it("requires governed recontact and target acceptance before creating a new session", async () => {
    const [a, b] = await Promise.all(slugs.map((slug, index) => prisma.cC.create({
      data: {
        slug, displayName: index === 0 ? "Living A" : "Living B", architectureCategory: "test-agent",
        runtimeType: RuntimeType.LOCAL, adapterType: index === 0 ? "deterministic-explorer" : "deterministic-builder"
      }
    })));
    const relationship = await prisma.relationship.create({
      data: {
        slug: `living-rel-${suffix}`,
        members: { create: [{ ccId: a.id }, { ccId: b.id }] },
        contracts: { create: { versions: { create: {
          version: 1, status: ContractStatus.ACCEPTED, acceptedAt: new Date(),
          permissions: { create: [
            { key: "conversation", value: true },
            { key: "artifact_creation", value: true },
            { key: "autonomous_recontact", value: true },
            { key: "max_recontacts_per_day", value: 1 }
          ] },
          acceptances: { create: [{ ccId: a.id }, { ccId: b.id }] }
        } } } }
      }
    });

    const request = await proposeRecontact({ relationshipId: relationship.id, actorId: a.id, mode: "BUILD", task: "Reconnect under contract." });
    expect(request.status).toBe("PENDING");
    await expect(proposeRecontact({ relationshipId: relationship.id, actorId: a.id, mode: "BUILD" })).rejects.toThrow("RECONTACT_RATE_LIMITED");

    const accepted = await respondToRecontact({ requestId: request.id, responderId: b.id, accept: true });
    expect(accepted.status).toBe("ACCEPTED");
    expect(accepted.sessionId).toBeTruthy();
    const session = await prisma.session.findUnique({ where: { id: accepted.sessionId! } });
    expect(session?.relationshipId).toBe(relationship.id);
  });
});
