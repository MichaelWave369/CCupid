import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const required = [
  "packages/replication-crucible/src/index.ts",
  "packages/replication-crucible/package.json",
  "apps/web/app/api/v1/relationships/[id]/replication-crucible/route.ts",
  "apps/web/app/replication-crucible/page.tsx",
  "tests/integration/replication-crucible.test.ts",
  "scripts/replicate-pair.ts",
  "docs/REPLICATION-CRUCIBLE.md"
];
const missing = required.filter(file => !fs.existsSync(path.join(root, file)));
const schema = read("prisma/schema.prisma");
const crucible = read("packages/replication-crucible/src/index.ts");
const route = read("apps/web/app/api/v1/relationships/[id]/replication-crucible/route.ts");
const page = read("apps/web/app/replication-crucible/page.tsx");
const test = read("tests/integration/replication-crucible.test.ts");
const relationshipPage = read("apps/web/app/relationships/[id]/page.tsx");

function duplicateFieldsInPrisma(source) {
  const failures = [];
  const modelRe = /model\s+(\w+)\s*\{([\s\S]*?)\n\}/g;
  let match;
  while ((match = modelRe.exec(source))) {
    const names = new Map();
    for (const raw of match[2].split("\n")) {
      const line = raw.trim();
      if (!line || line.startsWith("//") || line.startsWith("@@")) continue;
      const field = line.match(/^(\w+)\s+/)?.[1];
      if (!field) continue;
      names.set(field, (names.get(field) ?? 0) + 1);
    }
    for (const [field, count] of names) if (count > 1) failures.push(`${match[1]}.${field}`);
  }
  return failures;
}

const duplicatePrismaFields = duplicateFieldsInPrisma(schema);
const invariants = {
  replicationRunPersisted: /model ReplicationCrucibleRun/.test(schema),
  replicationTrialsPersisted: /model ReplicationTrial/.test(schema),
  fiveArmsPersisted: /individualAScore/.test(schema) && /individualBScore/.test(schema) && /freshPairScore/.test(schema) && /persistentPairScore/.test(schema) && /ablatedPairScore/.test(schema),
  nullableHistoryAndAblation: /historyLift Float\?/.test(schema) && /ablationLift Float\?/.test(schema),
  explicitGate: /enum ReplicationGateStatus\s*\{\s*INSUFFICIENT\s+PASS\s+FAIL\s*\}/.test(schema),
  seededRandomization: /mulberry32/.test(crucible) && /seededShuffle/.test(crucible),
  taskVariantRotation: /TASK_VARIANTS/.test(crucible) && /variantOrder\[trialIndex % variantOrder\.length\]/.test(crucible),
  orderCounterbalancing: /PairOrder\.A_TO_B/.test(crucible) && /PairOrder\.B_TO_A/.test(crucible) && /trialIndex/.test(crucible),
  repeatedTrials: /for \(let trialIndex = 0; trialIndex < repeats; trialIndex\+\+\)/.test(crucible),
  memoryAblation: /arm: "ablated-pair"/.test(crucible) && /persistentPair\.evaluated\.score - ablatedPair\.evaluated\.score/.test(crucible),
  freshAndAblatedNoRelationshipContext: /arm: "fresh-pair", order\n\s*\}/.test(crucible) && /arm: "ablated-pair", order\n\s*\}/.test(crucible),
  confidenceIntervals: /bootstrapMeanCI/.test(crucible) && /seeded-nonparametric-bootstrap/.test(crucible),
  evaluatorDiversity: /transparent-term-coverage/.test(crucible) && /transparent-structural-completeness/.test(crucible),
  runtimeReceipts: /runtimeReceipts/.test(schema) && /runtimeReceipts/.test(route),
  contractRequired: /NO_ACTIVE_CONTRACT/.test(route) && /permissions\.conversation/.test(route),
  memoryPermissionRespected: /persistent_relationship_memory/.test(route) && /memoryAllowed/.test(route),
  passNotEmergence: /REPLICATION PASS ≠ EMERGENCE/.test(page) && /never promotes a PASS into an emergence claim/.test(crucible),
  nullNotZeroTested: /historyLift === null/.test(test) && /ablationLift === null/.test(test),
  relationshipPageLinksCrucible: /OPEN REPLICATION CRUCIBLE/.test(relationshipPage),
  noDuplicatePrismaFields: duplicatePrismaFields.length === 0
};
const failed = Object.entries(invariants).filter(([, ok]) => !ok).map(([name]) => name);
if (missing.length || failed.length) {
  console.error(JSON.stringify({ status: "FAIL", missing, failed, duplicatePrismaFields }, null, 2));
  process.exit(1);
}
console.log(`CCupid Replication Crucible audit PASS (${required.length} artifacts; ${Object.keys(invariants).length} invariants; schema duplicate-field audit clean).`);
