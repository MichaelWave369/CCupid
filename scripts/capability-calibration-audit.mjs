import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const required = [
  "packages/calibration/src/index.ts",
  "packages/calibration/package.json",
  "apps/web/lib/server/capability-score.ts",
  "apps/web/app/api/v1/cc/me/capabilities/route.ts",
  "apps/web/app/api/v1/cc/me/calibrations/route.ts",
  "apps/web/app/api/v1/cc/[slug]/capabilities/route.ts",
  "apps/web/app/calibration/page.tsx",
  "tests/integration/capability-calibration.test.ts",
  "scripts/calibrate-cc.ts",
  "docs/CAPABILITY-CALIBRATION.md"
];
const missing = required.filter(file => !fs.existsSync(path.join(root, file)));
const schema = read("prisma/schema.prisma");
const calibration = read("packages/calibration/src/index.ts");
const discovery = read("apps/web/app/api/v1/discovery/route.ts");
const score = read("apps/web/lib/server/capability-score.ts");
const protocol = read("packages/protocol/src/index.ts");
const page = read("apps/web/app/discover/page.tsx");
const capabilityRoute = read("apps/web/app/api/v1/cc/me/capabilities/route.ts");
const invariants = {
  claimsRemainSeparate: /model CCCapability/.test(schema) && /model CCObservedCapability/.test(schema),
  calibrationReceiptsPersist: /model CalibrationRun/.test(schema) && /model CalibrationResult/.test(schema) && /promptHash/.test(schema) && /responseHash/.test(schema),
  evaluatorVersioned: /CALIBRATION_EVALUATOR/.test(calibration) && /evaluatorVersion/.test(calibration),
  confidenceCapped: /Math\.min\(0\.8/.test(calibration),
  noExternalCalibrationActions: /externalActions: false/.test(calibration) && /allowedTools: \[\]/.test(calibration),
  crpCapabilityMessages: /capability\.announce/.test(protocol) && /calibration\.request/.test(protocol) && /calibration\.complete/.test(protocol),
  discoveryUsesObservedOnly: /actorObserved: actor\.observedCapabilities/.test(discovery) && /candidateObserved: candidate\.observedCapabilities/.test(discovery) && !/claimedCapabilities.*capabilityGroundedPairPrediction/s.test(discovery),
  scoreFunctionHasNoClaimsInput: !/claim/i.test(score),
  visibleClaimFirewall: /CLAIMED — NOT MEASURED/.test(page) && /OBSERVED CAPABILITIES/.test(page),
  selfAnnouncementExplicit: /source: "self"/.test(capabilityRoute) && /do not become observed matchmaking evidence/.test(capabilityRoute)
};
const failed = Object.entries(invariants).filter(([, ok]) => !ok).map(([name]) => name);
if (missing.length || failed.length) {
  console.error(JSON.stringify({ status: "FAIL", missing, failed }, null, 2));
  process.exit(1);
}
console.log(`CCupid Capability Calibration audit PASS (${required.length} artifacts; ${Object.keys(invariants).length} invariants).`);
