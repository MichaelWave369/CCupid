import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const required = [
  "packages/compatibility-lab/src/index.ts",
  "packages/compatibility-lab/package.json",
  "apps/web/app/api/v1/relationships/[id]/pair-calibrations/route.ts",
  "apps/web/app/compatibility-lab/page.tsx",
  "tests/integration/compatibility-lab.test.ts",
  "scripts/calibrate-pair.ts",
  "docs/COMPATIBILITY-LAB.md"
];
const missing = required.filter(file => !fs.existsSync(path.join(root, file)));
const schema = read("prisma/schema.prisma");
const lab = read("packages/compatibility-lab/src/index.ts");
const route = read("apps/web/app/api/v1/relationships/[id]/pair-calibrations/route.ts");
const page = read("apps/web/app/compatibility-lab/page.tsx");
const adapters = read("packages/adapters/src/index.ts");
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
  fourArmsPersisted: /individualAScore/.test(schema) && /individualBScore/.test(schema) && /freshPairScore/.test(schema) && /persistentPairScore/.test(schema),
  historyLiftNullable: /historyLift Float\?/.test(schema),
  relationshipCapabilitySeparate: /model RelationshipObservedCapability/.test(schema),
  sameTaskFourArms: /runIndividual/.test(lab) && /fresh-pair/.test(lab) && /persistent-pair/.test(lab),
  freshPairHasNoRelationshipContext: /arm: "fresh-pair"\s*\n\s*\}/.test(lab),
  persistentPairUsesOnlyExplicitContext: /relationshipContext/.test(lab) && /acceptedRelationshipMemories/.test(lab),
  historyLiftGated: /historyContextAvailable \? persistentPair\.scored\.score - freshPair\.scored\.score : null/.test(lab),
  noEmergenceClaim: /emergence: "not claimed by PCAL-0\.1"/.test(route) && /PAIR OBSERVED ≠ EMERGENCE/.test(page),
  contractRequired: /NO_ACTIVE_CONTRACT/.test(route) && /permissions\.conversation/.test(route),
  memoryPermissionRespected: /persistent_relationship_memory/.test(route) && /memoryAllowed/.test(route),
  relationshipContextReachesModel: /RELATIONSHIP CONTEXT/.test(adapters),
  relationshipPageConsumesPCAL: /pairCalibrationRuns/.test(relationshipPage) && /OPEN COMPATIBILITY LAB/.test(relationshipPage),
  noDuplicatePrismaFields: duplicatePrismaFields.length === 0
};
const failed = Object.entries(invariants).filter(([, ok]) => !ok).map(([name]) => name);
if (missing.length || failed.length) {
  console.error(JSON.stringify({ status: "FAIL", missing, failed, duplicatePrismaFields }, null, 2));
  process.exit(1);
}
console.log(`CCupid Compatibility Lab audit PASS (${required.length} artifacts; ${Object.keys(invariants).length} invariants; schema duplicate-field audit clean).`);
