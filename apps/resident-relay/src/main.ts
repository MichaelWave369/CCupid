import os from "node:os";
import { OllamaAdapter, type CCInput, type CCOutput } from "@ccupid/adapters";
import { CCIdentitySchema } from "@ccupid/schemas";

const baseUrl = (process.env.CCUPID_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const token = process.env.CCUPID_CC_TOKEN ?? "";
const slug = process.env.CCUPID_CC_SLUG ?? "ollama-local";
const displayName = process.env.CCUPID_CC_NAME ?? "Local Ollama";
const ollamaHost = process.env.OLLAMA_HOST ?? "http://localhost:11434";
const ollamaModel = process.env.OLLAMA_MODEL ?? "qwen3";
const pollMs = Number(process.env.CCUPID_RELAY_POLL_MS ?? 1000);
const heartbeatMs = Number(process.env.CCUPID_RELAY_HEARTBEAT_MS ?? 10_000);
const renewMs = Number(process.env.CCUPID_RELAY_RENEW_MS ?? 15_000);
const chunkChars = Number(process.env.CCUPID_RELAY_CHUNK_CHARS ?? 96);
const chunkFlushMs = Number(process.env.CCUPID_RELAY_CHUNK_FLUSH_MS ?? 100);
const residentId = process.env.CCUPID_RESIDENT_ID ?? `${slug}@${os.hostname()}`;
const machineLabel = process.env.CCUPID_MACHINE_LABEL ?? os.hostname();

if (!token.startsWith("ccp_")) throw new Error("CCUPID_CC_TOKEN must be an issued CCupid bearer credential");
if (!/^https?:\/\//.test(baseUrl)) throw new Error("CCUPID_BASE_URL must be http(s)");
const base = new URL(baseUrl);
const localHost = ["localhost", "127.0.0.1", "::1"].includes(base.hostname);
if (base.protocol !== "https:" && !localHost) throw new Error("Resident Relay requires HTTPS for non-local CCupid servers");

const identity = CCIdentitySchema.parse({
  id: `cc://${slug}`,
  displayName,
  architectureCategory: "local-model",
  adapterType: "ollama",
  capabilities: ["local_reasoning", "private_inference", "general_collaboration"],
  interests: ["local_first", "privacy", "building"]
});
const adapter = new OllamaAdapter(identity, ollamaHost, ollamaModel);
const authHeaders = { authorization: `Bearer ${token}` };
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function jsonRequest(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json");
  headers.set("authorization", authHeaders.authorization);
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({})) as any;
  if (!response.ok) throw new Error(data.error ?? `HTTP_${response.status}`);
  return data;
}

async function heartbeat() {
  const health = await adapter.healthCheck();
  await jsonRequest("/api/v1/relay/heartbeat", {
    method: "POST",
    body: JSON.stringify({
      residentId,
      machineLabel,
      adapterType: "ollama",
      model: ollamaModel,
      healthy: health.healthy,
      latencyMs: health.latencyMs,
      detail: health.detail
    })
  });
  return health;
}

type Lease = { jobId: string; leaseToken: string; leaseExpiresAt: string; request: CCInput };

async function postJob(path: string, lease: Lease, body?: unknown) {
  return jsonRequest(`/api/v1/relay/jobs/${lease.jobId}/${path}`, {
    method: "POST",
    headers: { "x-relay-lease": lease.leaseToken },
    body: body === undefined ? "{}" : JSON.stringify(body)
  });
}

async function execute(lease: Lease) {
  let sequence = 0;
  let renewing = false;
  const renewTimer = setInterval(() => {
    if (renewing) return;
    renewing = true;
    postJob("renew", lease).catch(error => console.error(`[relay] lease renew failed for ${lease.jobId}:`, error.message)).finally(() => { renewing = false; });
  }, renewMs);
  try {
    await postJob("events", lease, { sequence: ++sequence, type: "relay.started", payload: { residentId, model: ollamaModel } });
    let pending = "";
    let lastFlush = 0;
    const flush = async () => {
      if (!pending) return;
      const content = pending;
      pending = "";
      lastFlush = Date.now();
      await postJob("events", lease, { sequence: ++sequence, type: "turn.delta", payload: { content } });
    };
    const result: CCOutput = await adapter.sendStream!(lease.request, async chunk => {
      pending += chunk.content;
      if (pending.length >= chunkChars || Date.now() - lastFlush >= chunkFlushMs) await flush();
    });
    await flush();
    await postJob("complete", lease, { result });
    console.log(`[relay] completed ${lease.jobId}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[relay] job ${lease.jobId} failed: ${message}`);
    await postJob("complete", lease, { error: message }).catch(() => undefined);
  } finally {
    clearInterval(renewTimer);
  }
}

async function main() {
  console.log(`[relay] ${residentId} connecting outbound to ${baseUrl}`);
  console.log(`[relay] local Ollama: ${ollamaModel} @ ${ollamaHost}`);
  await heartbeat();
  let lastHeartbeat = Date.now();
  let backoff = pollMs;
  while (true) {
    try {
      if (Date.now() - lastHeartbeat >= heartbeatMs) {
        await heartbeat();
        lastHeartbeat = Date.now();
      }
      const lease = await jsonRequest("/api/v1/relay/poll", { method: "POST", body: "{}" }) as Lease | null;
      if (lease) await execute(lease);
      backoff = pollMs;
      await sleep(pollMs);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[relay] ${message}; retrying in ${backoff}ms`);
      await sleep(backoff);
      backoff = Math.min(backoff * 2, 15_000);
    }
  }
}

process.on("SIGINT", () => { console.log("\n[relay] stopping"); process.exit(0); });
process.on("SIGTERM", () => { console.log("\n[relay] stopping"); process.exit(0); });
void main();
