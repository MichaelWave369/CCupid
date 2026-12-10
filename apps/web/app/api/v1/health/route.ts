
import { databaseHealth } from "@ccupid/database";
import { ok } from "../../../../lib/server/http";
export const runtime = "nodejs";
export async function GET() { return ok({ service: "ccupid", version: "0.8.0", database: await databaseHealth() }); }
