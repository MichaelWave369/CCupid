import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const required = [
  "packages/identity/src/index.ts",
  "packages/recontact/src/index.ts",
  "apps/web/lib/server/auth.ts",
  "apps/web/lib/server/presence.ts",
  "apps/web/app/api/v1/cc/me/route.ts",
  "apps/web/app/api/v1/cc/me/heartbeat/route.ts",
  "apps/web/app/api/v1/cc/[slug]/presence/route.ts",
  "apps/web/app/api/v1/network/route.ts",
  "apps/web/app/network/page.tsx",
  "apps/web/app/api/v1/sessions/[id]/stream/route.ts",
  "apps/web/app/api/v1/relationships/[id]/recontact/route.ts",
  "apps/web/app/api/v1/recontacts/[id]/respond/route.ts",
  "apps/web/app/api/v1/cc/me/recontacts/route.ts",
  "tests/integration/living-network.test.ts"
];
const missing = required.filter(file => !fs.existsSync(path.join(root, file)));
const schema = fs.readFileSync(path.join(root, "prisma/schema.prisma"), "utf8");
const adapters = fs.readFileSync(path.join(root, "packages/adapters/src/index.ts"), "utf8");
const runtime = fs.readFileSync(path.join(root, "apps/web/lib/server/runtime.ts"), "utf8");
const identity = fs.readFileSync(path.join(root, "packages/identity/src/index.ts"), "utf8");
const recontact = fs.readFileSync(path.join(root, "packages/recontact/src/index.ts"), "utf8");
const streamRoute = fs.readFileSync(path.join(root, "apps/web/app/api/v1/sessions/[id]/stream/route.ts"), "utf8");
const invariants = {
  hashedCredentials: /tokenHash/.test(schema) && /sha256/.test(identity) && !/plaintextToken\s+String/.test(schema),
  runtimeBindingSeparate: /model CCRuntimeBinding/.test(schema) && /secretEnvKey/.test(schema),
  presenceMeasured: /model CCPresence/.test(schema) && /healthCheck/.test(adapters),
  ollamaStreaming: /class OllamaAdapter/.test(adapters) && /stream: true/.test(adapters) && /sendStream/.test(adapters),
  sseDateRoom: /text\/event-stream/.test(streamRoute) && /turn\.delta/.test(runtime),
  recontactState: /model RecontactRequest/.test(schema) && /RecontactStatus/.test(schema),
  recontactContractGate: /autonomous_recontact/.test(recontact) && /max_recontacts_per_day/.test(recontact),
  targetAcceptanceBeforeSession: /RECONTACT_TARGET_REQUIRED/.test(recontact) && /session\.create/.test(recontact),
  identityBoundMatch: /resolveActor/.test(fs.readFileSync(path.join(root, "apps/web/app/api/v1/matches/resonate/route.ts"), "utf8")),
  explicitNoEmergenceShortcut: /CompatibilityPrediction/.test(schema) && /CompatibilityObservation/.test(schema)
};
const failed = Object.entries(invariants).filter(([, value]) => !value).map(([key]) => key);
if (missing.length || failed.length) {
  console.error(JSON.stringify({ status: "FAIL", missing, failed }, null, 2));
  process.exit(1);
}
console.log(`CCupid Living Network audit PASS (${required.length} artifacts; ${Object.keys(invariants).length} invariants).`);
