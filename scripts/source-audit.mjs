import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const required = [
  "package.json", "tsconfig.json", "prisma/schema.prisma",
  "packages/schemas/src/index.ts", "packages/protocol/src/index.ts",
  "packages/matching/src/index.ts", "packages/contracts/src/index.ts",
  "packages/ledger/src/index.ts", "packages/adapters/src/index.ts",
  "packages/relationships/src/index.ts", "packages/memory/src/index.ts",
  "packages/sessions/src/index.ts", "packages/observatory/src/index.ts",
  "packages/experiments/src/index.ts", "tests/integration/first-spark.test.ts",
  "tests/security/governance.test.ts"
];

const missing = required.filter(p => !fs.existsSync(path.join(root, p)));
if (missing.length) {
  console.error("Missing required files:", missing);
  process.exit(1);
}

JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
JSON.parse(fs.readFileSync(path.join(root, "tsconfig.json"), "utf8"));

const prisma = fs.readFileSync(path.join(root, "prisma/schema.prisma"), "utf8");
for (const invariant of ["model CC", "model Relationship", "model ContractVersion", "model RelationshipMemory", "model LedgerEntry"]) {
  if (!prisma.includes(invariant)) throw new Error(`Prisma invariant missing: ${invariant}`);
}

const firstSpark = fs.readFileSync(path.join(root, "tests/integration/first-spark.test.ts"), "utf8");
for (const invariant of ["resonate", "contract.accepted", "runBuildDate", "memory.accepted", "ledger.verify"]) {
  if (!firstSpark.includes(invariant)) throw new Error(`First Spark invariant missing: ${invariant}`);
}

console.log(`CCupid source audit PASS (${required.length} required artifacts present).`);
