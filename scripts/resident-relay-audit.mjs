import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const required = [
  "packages/relay/src/index.ts",
  "apps/resident-relay/src/main.ts",
  "apps/resident-relay/package.json",
  "apps/web/lib/server/relay-adapter.ts",
  "apps/web/app/api/v1/relay/heartbeat/route.ts",
  "apps/web/app/api/v1/relay/poll/route.ts",
  "apps/web/app/api/v1/relay/jobs/[id]/events/route.ts",
  "apps/web/app/api/v1/relay/jobs/[id]/renew/route.ts",
  "apps/web/app/api/v1/relay/jobs/[id]/complete/route.ts",
  "tests/integration/resident-relay.test.ts",
  "docs/RESIDENT-RELAY.md",
  "scripts/reset-relay-resident.ts"
];
const missing = required.filter(file => !fs.existsSync(path.join(root, file)));
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const schema = read("prisma/schema.prisma");
const relay = read("packages/relay/src/index.ts");
const daemon = read("apps/resident-relay/src/main.ts");
const serverAdapter = read("apps/web/lib/server/relay-adapter.ts");
const seed = read("prisma/seed.ts");
const runtime = read("apps/web/lib/server/runtime.ts");
const network = read("apps/web/app/api/v1/network/route.ts");
const heartbeatRoute = read("apps/web/app/api/v1/relay/heartbeat/route.ts");
const pollRoute = read("apps/web/app/api/v1/relay/poll/route.ts");
const presence = read("apps/web/lib/server/presence.ts");
const reset = read("scripts/reset-relay-resident.ts");
const invariants = {
  explicitTransport: /enum RuntimeTransport\s*\{\s*DIRECT\s+RELAY\s*\}/.test(schema) && /transport RuntimeTransport/.test(schema),
  targetScopedQueue: /model RelayJob/.test(schema) && /ccId String/.test(schema) && /where: \{ ccId, status: RelayJobStatus\.QUEUED \}/.test(relay),
  leaseHashAtRest: /leaseTokenHash String\?/.test(schema) && /sha256/.test(relay) && !/leaseToken String/.test(schema),
  leaseRenewal: /renewRelayLease/.test(relay) && /RELAY_RENEW_MS/.test(daemon),
  runningExpiryFailsClosed: /RELAY_LEASE_EXPIRED_DURING_RUN/.test(relay) && /status: RelayJobStatus\.FAILED/.test(relay),
  outboundOnlyDaemon: /\/api\/v1\/relay\/poll/.test(daemon) && /\/api\/v1\/relay\/heartbeat/.test(daemon) && !/createServer\(|\.listen\(/.test(daemon),
  localOllamaOnlyInDaemon: /new OllamaAdapter\(identity, ollamaHost/.test(daemon) && /transport === "RELAY"/.test(read("apps/web/lib/server/adapters.ts")),
  seededWithoutPublicEndpoint: /RuntimeTransport\.RELAY/.test(seed) && /endpoint: null/.test(seed) && /inboundPortsRequired: false/.test(seed),
  streamedRelayEvents: /turn\.delta/.test(daemon) && /turn\.delta/.test(serverAdapter),
  committedCRPBoundary: /makeCRP/.test(runtime) && /session\.message/.test(runtime),
  targetAndLeaseChecks: /RELAY_JOB_TARGET_MISMATCH/.test(relay) && /RELAY_LEASE_INVALID/.test(relay) && /RELAY_LEASE_EXPIRED/.test(relay),
  distinctDateParticipants: /builderCC\.id === explorerCC\.id/.test(runtime),
  sanitizedNetworkSurface: /transport: cc\.runtimeBinding\?\.transport/.test(network) && !/endpoint: cc\.runtimeBinding/.test(network) && !/residentId: cc\.relayResident/.test(network) && !/machineLabel: cc\.relayResident/.test(network),
  noResidentIdInPublicPresenceDetail: !/Resident relay \${input\.residentId}/.test(relay),
  staleHeartbeatReadsOffline: /CCUPID_RELAY_PRESENCE_TTL_MS/.test(presence) && /PresenceStatus\.OFFLINE/.test(presence) && /effectivePresence/.test(network),
  operatorBindingAuthoritative: /RELAY_RUNTIME_MISMATCH/.test(heartbeatRoute) && /binding\.adapterType/.test(heartbeatRoute) && /binding\.model/.test(heartbeatRoute),
  healthyHeartbeatBeforeWork: /RELAY_HEARTBEAT_REQUIRED/.test(pollRoute) && /resident\.status !== "ONLINE"/.test(pollRoute),
  residentReplacementIsExplicit: /RELAY_RESIDENT_ID_MISMATCH/.test(heartbeatRoute) && /RELAY_RESIDENT_RESET/.test(reset)
};
const failed = Object.entries(invariants).filter(([, ok]) => !ok).map(([name]) => name);
if (missing.length || failed.length) {
  console.error(JSON.stringify({ status: "FAIL", missing, failed }, null, 2));
  process.exit(1);
}
console.log(`CCupid Resident Relay audit PASS (${required.length} artifacts; ${Object.keys(invariants).length} invariants).`);
