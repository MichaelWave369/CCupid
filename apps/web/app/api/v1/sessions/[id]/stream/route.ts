import { runPersistedBuildDate, type RuntimeEvent } from "../../../../../../lib/server/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sse(event: RuntimeEvent) {
  return `event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const emit = (event: RuntimeEvent) => controller.enqueue(encoder.encode(sse(event)));
      void runPersistedBuildDate(id, emit)
        .catch(error => {
          controller.enqueue(encoder.encode(`event: stream.error\ndata: ${JSON.stringify({ error: error instanceof Error ? error.message : String(error) })}\n\n`));
        })
        .finally(() => controller.close());
    }
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no"
    }
  });
}
