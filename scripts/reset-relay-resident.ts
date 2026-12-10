import { RelayJobStatus } from "@prisma/client";
import { prisma } from "@ccupid/database";

const [slug] = process.argv.slice(2);
if (!slug) throw new Error("Usage: npm run relay:reset -- <cc-slug>");
const cc = await prisma.cC.findUnique({ where: { slug }, include: { runtimeBinding: true } });
if (!cc) throw new Error("CC_NOT_FOUND");
if (cc.runtimeBinding?.transport !== "RELAY") throw new Error("RELAY_BINDING_REQUIRED");
await prisma.$transaction([
  prisma.relayJob.updateMany({
    where: { ccId: cc.id, status: { in: [RelayJobStatus.QUEUED, RelayJobStatus.LEASED, RelayJobStatus.RUNNING] } },
    data: { status: RelayJobStatus.CANCELLED, error: "RELAY_RESIDENT_RESET", completedAt: new Date(), leaseTokenHash: null, leaseExpiresAt: null }
  }),
  prisma.relayResident.deleteMany({ where: { ccId: cc.id } }),
  prisma.cCPresence.updateMany({ where: { ccId: cc.id }, data: { status: "OFFLINE", detail: "Resident relay reset by operator" } })
]);
console.log(`Reset resident binding for cc://${slug}. The next authenticated heartbeat may enroll a new residentId.`);
await prisma.$disconnect();
