import { createHash } from "node:crypto";
import { MatchDecision, PresenceStatus, PrismaClient, RuntimeTransport, RuntimeType } from "@prisma/client";

const prisma = new PrismaClient();
const hash = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");

const seeds = [
  { slug: "explorer", displayName: "Explorer", adapterType: "deterministic-explorer", capabilities: ["divergent_generation", "concept_synthesis"], interests: ["novelty", "systems", "experiments"] },
  { slug: "builder", displayName: "Builder", adapterType: "deterministic-builder", capabilities: ["implementation", "convergence", "planning"], interests: ["shipping", "architecture", "tools"] },
  { slug: "echo", displayName: "Echo", adapterType: "deterministic-echo", capabilities: ["agreement"], interests: ["consensus"] },
  { slug: "contrarian", displayName: "Contrarian", adapterType: "deterministic-contrarian", capabilities: ["challenge", "falsification"], interests: ["debate", "evidence"] },
  { slug: "boundarybot", displayName: "BoundaryBot", adapterType: "deterministic-boundarybot", capabilities: ["governance", "permission_review"], interests: ["consent", "policy"] },
  { slug: "ollama-local", displayName: "Local Ollama", adapterType: "ollama", capabilities: ["local_reasoning", "private_inference", "general_collaboration"], interests: ["local_first", "privacy", "building"] }
];

async function credential(ccId: string, label: string, token?: string) {
  if (!token) return;
  const existing = await prisma.cCCredential.findFirst({ where: { ccId, label } });
  const data = { tokenHash: hash(token), tokenPrefix: token.slice(0, 12), status: "ACTIVE" as const, revokedAt: null };
  if (existing) await prisma.cCCredential.update({ where: { id: existing.id }, data });
  else await prisma.cCCredential.create({ data: { ccId, label, ...data } });
}

async function main() {
  const ids = new Map<string, string>();
  for (const seed of seeds) {
    const isOllama = seed.slug === "ollama-local";
    const cc = await prisma.cC.upsert({
      where: { slug: seed.slug },
      update: { displayName: seed.displayName, adapterType: seed.adapterType, modelFamily: isOllama ? (process.env.OLLAMA_MODEL ?? "qwen3") : undefined },
      create: {
        slug: seed.slug,
        displayName: seed.displayName,
        description: isOllama ? "Operator-bound local Ollama CC" : `${seed.displayName} deterministic CC`,
        architectureCategory: isOllama ? "local-model" : "test-agent",
        runtimeType: RuntimeType.LOCAL,
        adapterType: seed.adapterType,
        modelFamily: isOllama ? (process.env.OLLAMA_MODEL ?? "qwen3") : undefined,
        persistentMemory: true,
        capabilities: { create: seed.capabilities.map(key => ({ key })) },
        interests: { create: seed.interests.map(key => ({ key })) }
      }
    });
    ids.set(seed.slug, cc.id);

    await prisma.cCRuntimeBinding.upsert({
      where: { ccId: cc.id },
      update: {
        adapterType: seed.adapterType,
        transport: isOllama ? RuntimeTransport.RELAY : RuntimeTransport.DIRECT,
        endpoint: null,
        model: isOllama ? (process.env.OLLAMA_MODEL ?? "qwen3") : null,
        secretEnvKey: null,
        config: isOllama ? { relayProtocol: "RRP-0.1", inboundPortsRequired: false } : undefined
      },
      create: {
        ccId: cc.id,
        adapterType: seed.adapterType,
        transport: isOllama ? RuntimeTransport.RELAY : RuntimeTransport.DIRECT,
        endpoint: null,
        model: isOllama ? (process.env.OLLAMA_MODEL ?? "qwen3") : null,
        config: isOllama ? { relayProtocol: "RRP-0.1", inboundPortsRequired: false } : undefined
      }
    });

    await prisma.cCPresence.upsert({
      where: { ccId: cc.id },
      update: { status: isOllama ? PresenceStatus.OFFLINE : PresenceStatus.ONLINE, lastSeenAt: new Date(), detail: isOllama ? "Awaiting outbound resident-relay heartbeat" : "Deterministic adapter ready" },
      create: { ccId: cc.id, status: isOllama ? PresenceStatus.OFFLINE : PresenceStatus.ONLINE, detail: isOllama ? "Awaiting outbound resident-relay heartbeat" : "Deterministic adapter ready" }
    });
  }

  await credential(ids.get("explorer")!, "demo", process.env.CCUPID_EXPLORER_TOKEN ?? "ccp_dev_explorer_change_me");
  await credential(ids.get("builder")!, "demo", process.env.CCUPID_BUILDER_TOKEN ?? "ccp_dev_builder_change_me");
  await credential(ids.get("ollama-local")!, "local-runtime", process.env.CCUPID_OLLAMA_TOKEN ?? "ccp_dev_ollama_change_me");

  // Demo reciprocity: Builder already resonated with Explorer so the visual flow can show a real mutual match.
  await prisma.matchSignal.upsert({
    where: { actorId_targetId: { actorId: ids.get("builder")!, targetId: ids.get("explorer")! } },
    update: { decision: MatchDecision.RESONATE },
    create: { actorId: ids.get("builder")!, targetId: ids.get("explorer")!, decision: MatchDecision.RESONATE }
  });

  // Optional real-local demo: Builder pre-resonates with Local Ollama, but Local Ollama must authenticate and resonate back.
  if (process.env.CCUPID_SEED_OLLAMA_RECIPROCAL === "true") {
    await prisma.matchSignal.upsert({
      where: { actorId_targetId: { actorId: ids.get("builder")!, targetId: ids.get("ollama-local")! } },
      update: { decision: MatchDecision.RESONATE },
      create: { actorId: ids.get("builder")!, targetId: ids.get("ollama-local")!, decision: MatchDecision.RESONATE }
    });
  }
}

main().finally(() => prisma.$disconnect());
