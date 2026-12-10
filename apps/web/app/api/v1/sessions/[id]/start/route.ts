
import { runPersistedBuildDate } from "../../../../../../lib/server/runtime";
import { fail, ok } from "../../../../../../lib/server/http";
export const runtime = "nodejs";
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { const { id } = await params; return ok(await runPersistedBuildDate(id)); }
  catch(e) { return fail(e); }
}
