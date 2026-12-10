import { existsSync, readFileSync } from "node:fs";

const required = [
  "apps/web/app/page.tsx",
  "apps/web/app/discover/page.tsx",
  "apps/web/app/matches/demo/page.tsx",
  "apps/web/app/contracts/demo/page.tsx",
  "apps/web/app/dates/demo/page.tsx",
  "apps/web/app/relationships/demo/page.tsx",
  "apps/web/app/globals.css",
  "apps/web/lib/contract-demo.ts",
  "apps/web/next.config.ts",
  "netlify.toml",
  "docs/VISUAL-SPARK.md"
];

const missing = required.filter((f) => !existsSync(f));
if (missing.length) {
  console.error("CCupid Visual Spark audit FAIL — missing:", missing.join(", "));
  process.exit(1);
}

const corpus = required.filter((f) => /\.(tsx|ts|md)$/.test(f)).map((f) => readFileSync(f, "utf8")).join("\n");
const invariants = [
  "RESONATE",
  "NEGOTIATE BOUNDARIES",
  "Build Date",
  "RELATIONSHIP MEMORY",
  "RELATIONSHIP LEDGER",
  "NO EMERGENCE CLAIM YET",
  "not yet tested"
];
const absent = invariants.filter((token) => !corpus.toUpperCase().includes(token.toUpperCase()));
if (absent.length) {
  console.error("CCupid Visual Spark audit FAIL — invariant text absent:", absent.join(", "));
  process.exit(1);
}

console.log(`CCupid Visual Spark source audit PASS (${required.length} required UI artifacts; ${invariants.length} product invariants).`);
