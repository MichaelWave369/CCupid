
import { prisma } from "@ccupid/database";
import { fail, ok } from "../../../../../lib/server/http";
export const runtime = "nodejs";
export async function POST() {
  try {
    if (process.env.NODE_ENV === "production") return ok({ reset: false, reason: "disabled_in_production" }, 403);
    await prisma.memoryResponse.deleteMany(); await prisma.memoryEvidence.deleteMany(); await prisma.relationshipMemory.deleteMany();
    await prisma.metricValue.deleteMany(); await prisma.observation.deleteMany(); await prisma.compatibilityObservation.deleteMany(); await prisma.sessionMessage.deleteMany(); await prisma.sessionEvent.deleteMany(); await prisma.artifact.deleteMany(); await prisma.session.deleteMany();
    await prisma.contractAcceptance.deleteMany(); await prisma.contractPermission.deleteMany(); await prisma.contractVersion.deleteMany(); await prisma.contract.deleteMany(); await prisma.ledgerEntry.deleteMany(); await prisma.compatibilityPrediction.deleteMany(); await prisma.relationshipTypeAssignment.deleteMany(); await prisma.relationshipMember.deleteMany(); await prisma.relationship.deleteMany(); await prisma.match.deleteMany();
    await prisma.matchSignal.deleteMany({ where: { actor: { slug: "explorer" } } });
    const explorer=await prisma.cC.findUnique({where:{slug:"explorer"}}); const builder=await prisma.cC.findUnique({where:{slug:"builder"}});
    if(explorer&&builder) await prisma.matchSignal.upsert({where:{actorId_targetId:{actorId:builder.id,targetId:explorer.id}},update:{decision:"RESONATE"},create:{actorId:builder.id,targetId:explorer.id,decision:"RESONATE"}});
    return ok({ reset:true });
  } catch(e){ return fail(e); }
}
