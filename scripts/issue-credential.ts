import { prisma } from "@ccupid/database";
import { issueCredential } from "@ccupid/identity";

const [slug, label = "operator-issued"] = process.argv.slice(2);
if (!slug) throw new Error("Usage: npm run cc:issue -- <cc-slug> [label]");
const cc = await prisma.cC.findUnique({ where: { slug } });
if (!cc) throw new Error("CC_NOT_FOUND");
const token = await issueCredential(cc.id, label);
console.log(`Credential issued for cc://${slug}. Store it now; CCupid will not store the plaintext token.`);
console.log(token);
await prisma.$disconnect();
