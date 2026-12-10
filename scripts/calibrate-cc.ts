import { prisma } from "@ccupid/database";
import { runCalibration } from "@ccupid/calibration";
import { adapterFor } from "../apps/web/lib/server/adapters";

const slug = process.argv[2] ?? "ollama-local";
const cc = await prisma.cC.findUnique({ where: { slug }, include: { capabilities: true, runtimeBinding: true } });
if (!cc) throw new Error("CC_NOT_FOUND");
const result = await runCalibration({ ccId: cc.id, adapter: adapterFor(cc) });
console.log(JSON.stringify({ id: result?.id, status: result?.status, cc: `cc://${slug}`, results: result?.results }, null, 2));
await prisma.$disconnect();
