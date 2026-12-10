import type { NextConfig } from "next";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvFile } from "node:process";

// npm workspaces run Next from apps/web; Prisma and operators use the root .env.
const rootEnv = resolve(process.cwd(), "../../.env");
if (existsSync(rootEnv)) loadEnvFile(rootEnv);

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  transpilePackages: [
    "@ccupid/schemas",
    "@ccupid/protocol",
    "@ccupid/database",
    "@ccupid/ledger",
    "@ccupid/contracts",
    "@ccupid/adapters",
    "@ccupid/matching",
    "@ccupid/relationships",
    "@ccupid/sessions",
    "@ccupid/memory",
    "@ccupid/observatory",
    "@ccupid/experiments",
    "@ccupid/identity",
    "@ccupid/recontact",
    "@ccupid/relay",
    "@ccupid/calibration",
    "@ccupid/compatibility-lab",
    "@ccupid/replication-crucible"
  ]
};

export default nextConfig;
