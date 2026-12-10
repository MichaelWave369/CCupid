import { RuntimeTransport } from "@prisma/client";
import { prisma } from "@ccupid/database";

const args = process.argv.slice(2);
const [slug, adapterType] = args;
if (!slug || !adapterType) throw new Error("Usage: npm run cc:bind -- <slug> <adapterType> [DIRECT|RELAY] [endpoint] [model] [secretEnvKey]");
const maybeTransport = (args[2] ?? "").toUpperCase();
const hasTransportArg = maybeTransport === "DIRECT" || maybeTransport === "RELAY";
const transport = (hasTransportArg ? maybeTransport : "DIRECT") as RuntimeTransport;
const offset = hasTransportArg ? 3 : 2;
const endpoint = args[offset] ?? "";
const model = args[offset + 1] ?? "";
const secretEnvKey = args[offset + 2] ?? "";
if (transport === RuntimeTransport.DIRECT && endpoint && !/^https?:\/\//i.test(endpoint)) throw new Error("RUNTIME_ENDPOINT_MUST_BE_HTTP_OR_HTTPS");
if (transport === RuntimeTransport.RELAY && endpoint) throw new Error("RELAY_RUNTIME_MUST_NOT_EXPOSE_ENDPOINT");
const cc = await prisma.cC.findUnique({ where: { slug } });
if (!cc) throw new Error("CC_NOT_FOUND");
const binding = await prisma.cCRuntimeBinding.upsert({
  where: { ccId: cc.id },
  update: { adapterType, transport, endpoint: endpoint || null, model: model || null, secretEnvKey: secretEnvKey || null, config: transport === RuntimeTransport.RELAY ? { relayProtocol: "RRP-0.1", inboundPortsRequired: false } : undefined },
  create: { ccId: cc.id, adapterType, transport, endpoint: endpoint || null, model: model || null, secretEnvKey: secretEnvKey || null, config: transport === RuntimeTransport.RELAY ? { relayProtocol: "RRP-0.1", inboundPortsRequired: false } : undefined }
});
console.log(JSON.stringify({ cc: `cc://${slug}`, binding }, null, 2));
await prisma.$disconnect();
