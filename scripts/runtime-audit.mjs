import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(process.cwd());
const required=[
  'docker-compose.yml',
  'prisma/schema.prisma',
  'apps/web/app/api/v1/discovery/route.ts',
  'apps/web/app/api/v1/matches/resonate/route.ts',
  'apps/web/app/api/v1/contracts/route.ts',
  'apps/web/app/api/v1/contracts/[id]/accept/route.ts',
  'apps/web/app/api/v1/sessions/route.ts',
  'apps/web/app/api/v1/sessions/[id]/start/route.ts',
  'apps/web/app/api/v1/relationships/[id]/route.ts',
  'apps/web/app/api/v1/relationships/[id]/memories/route.ts',
  'apps/web/app/api/v1/memories/[id]/respond/route.ts',
  'apps/web/app/matches/[id]/page.tsx',
  'apps/web/app/contracts/[id]/page.tsx',
  'apps/web/app/dates/[id]/page.tsx',
  'apps/web/app/relationships/[id]/page.tsx',
  'apps/web/lib/server/matching.ts',
  'apps/web/lib/server/runtime.ts',
  'apps/web/lib/server/ledger.ts'
];
const missing=required.filter(f=>!fs.existsSync(path.join(root,f)));
const schema=fs.readFileSync(path.join(root,'prisma/schema.prisma'),'utf8');
const runtime=fs.readFileSync(path.join(root,'apps/web/lib/server/runtime.ts'),'utf8');
const discover=fs.readFileSync(path.join(root,'apps/web/app/discover/page.tsx'),'utf8');
const next=fs.readFileSync(path.join(root,'apps/web/next.config.ts'),'utf8');
const invariants={
  matchSignalsPersisted:/model MatchSignal/.test(schema),
  contractAcceptancesPersisted:/model ContractAcceptance/.test(schema),
  sessionEventsPersisted:/model SessionEvent/.test(schema),
  crpOnRuntimePath:/makeCRP/.test(runtime)&&/crp\.session\.message/.test(runtime),
  discoverUsesRuntimeApi:/api\/v1\/matches\/resonate/.test(discover),
  noStaticExport:!next.includes('output: "export"'),
  postgresLocalHarness:fs.readFileSync(path.join(root,'docker-compose.yml'),'utf8').includes('postgres:16-alpine'),
  evidenceStillSeparate:/CompatibilityPrediction/.test(schema)&&/CompatibilityObservation/.test(schema)
};
const failed=Object.entries(invariants).filter(([,v])=>!v).map(([k])=>k);
if(missing.length||failed.length){console.error(JSON.stringify({status:'FAIL',missing,failed},null,2));process.exit(1)}
console.log(`CCupid Runtime Spark audit PASS (${required.length} runtime artifacts; ${Object.keys(invariants).length} invariants).`);
