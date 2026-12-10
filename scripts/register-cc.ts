import { RuntimeTransport, RuntimeType, PresenceStatus } from "@prisma/client";
import { prisma } from "@ccupid/database";

async function main() {
  const [slug, displayName, model] = process.argv.slice(2);
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 64 ||
      !displayName?.trim() || displayName.length > 120 || !model?.trim() || model.length > 200) {
    throw new Error("Usage: npm run cc:register -- <slug> <display-name> <installed-ollama-model>");
  }
  const cc = await prisma.cC.create({ data: {
    slug, displayName: displayName.trim(), modelFamily: model.trim(),
    description: "Operator-registered local model; capabilities not yet calibrated.",
    architectureCategory: "local-model", runtimeType: RuntimeType.LOCAL, adapterType: "ollama",
    runtimeBinding: { create: { adapterType: "ollama", transport: RuntimeTransport.RELAY, model: model.trim(), config: { relayProtocol: "RRP-0.1", inboundPortsRequired: false } } },
    presence: { create: { status: PresenceStatus.OFFLINE, detail: "Awaiting authenticated resident heartbeat" } }
  }});
  console.log(`Registered cc://${cc.slug} (OFFLINE). Issue a credential with npm run cc:issue -- ${cc.slug}`);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
