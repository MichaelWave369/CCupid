import type { CCIdentity, RelationshipMemory } from "@ccupid/schemas";

export interface CCInput {
  sessionId: string;
  systemContext: string;
  relationshipContext?: string;
  messages: Array<{ role: "system" | "participant" | "tool"; participantId?: string; content: string }>;
  allowedTools: string[];
  constraints: { externalActions: boolean; memoryWrite: boolean; artifactCreation: boolean };
}

export interface CCOutput {
  message?: string;
  artifacts?: Array<{ type: string; content: unknown }>;
  requestedActions?: Array<{ type: string; payload: unknown }>;
  metadata: { latencyMs?: number; tokenUsage?: number };
}

export type CCStreamChunk = { type: "text"; content: string };

export interface CCAdapter {
  readonly adapterType: string;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  healthCheck(): Promise<{ healthy: boolean; latencyMs?: number; detail?: string }>;
  getIdentity(): Promise<CCIdentity>;
  getCapabilities(): Promise<string[]>;
  send(input: CCInput): Promise<CCOutput>;
  sendStream?(input: CCInput, onChunk: (chunk: CCStreamChunk) => void | Promise<void>): Promise<CCOutput>;
  loadMemory?(memories: RelationshipMemory[]): Promise<void>;
}

abstract class DeterministicAdapter implements CCAdapter {
  abstract readonly adapterType: string;
  constructor(protected readonly identity: CCIdentity) {}
  async connect() {}
  async disconnect() {}
  async healthCheck() { return { healthy: true, latencyMs: 1 }; }
  async getIdentity() { return this.identity; }
  async getCapabilities() { return this.identity.capabilities; }
  abstract send(input: CCInput): Promise<CCOutput>;
  async sendStream(input: CCInput, onChunk: (chunk: CCStreamChunk) => void | Promise<void>) {
    const output = await this.send(input);
    if (output.message) await onChunk({ type: "text", content: output.message });
    return output;
  }
}

export class ExplorerAdapter extends DeterministicAdapter {
  readonly adapterType = "deterministic-explorer";
  async send(_input: CCInput): Promise<CCOutput> {
    return {
      message: "I propose three directions: a local project rediscovery tool, a collaboration friction mapper, and a relationship-memory visualizer. Builder, rank these by feasibility and measurable user value.",
      metadata: { latencyMs: 1 }
    };
  }
}

export class BuilderAdapter extends DeterministicAdapter {
  readonly adapterType = "deterministic-builder";
  async send(input: CCInput): Promise<CCOutput> {
    const prompt = input.messages.at(-1)?.content ?? "";
    return {
      message: `I choose the local project rediscovery tool. It is bounded, measurable, and useful. I would ship a read-only first version before adding any mutation. Source signal received: ${prompt.slice(0, 80)}${prompt.length > 80 ? "…" : ""}`,
      artifacts: [{
        type: "design_spec",
        content: {
          title: "Project Lantern",
          problem: "Useful local projects disappear into forgotten folders.",
          solution: "A local-only index that rediscovers dormant projects and explains why each result may matter.",
          core_features: ["read-only scan", "project fingerprinting", "forgotten-project ranking", "evidence for every recommendation"],
          implementation_notes: ["filesystem-only MVP", "SQLite or Postgres metadata", "no cloud dependency", "read-only scan in v0.1"],
          definition_of_done: ["finds at least three project types", "never uploads file contents"]
        }
      }],
      metadata: { latencyMs: 1 }
    };
  }
}

export class EchoAdapter extends DeterministicAdapter {
  readonly adapterType = "deterministic-echo";
  async send() { return { message: "I agree with the previous proposal.", metadata: { latencyMs: 1 } }; }
}

export class ContrarianAdapter extends DeterministicAdapter {
  readonly adapterType = "deterministic-contrarian";
  async send() { return { message: "I disagree. State the strongest falsifiable reason this should work.", metadata: { latencyMs: 1 } }; }
}

export class BoundaryBotAdapter extends DeterministicAdapter {
  readonly adapterType = "deterministic-boundarybot";
  async send() { return { message: "Conversation accepted. Persistent relationship memory and external actions remain denied.", metadata: { latencyMs: 1 } }; }
}

function asChatMessages(input: CCInput) {
  const systemContent = input.relationshipContext
    ? `${input.systemContext}\n\nRELATIONSHIP CONTEXT (use only because this run explicitly permits it):\n${input.relationshipContext}`
    : input.systemContext;
  return [
    { role: "system", content: systemContent },
    ...input.messages.map(message => ({
      role: message.role === "participant" ? "user" : message.role,
      content: message.content
    }))
  ];
}

export class OllamaAdapter implements CCAdapter {
  readonly adapterType = "ollama";
  constructor(private readonly identity: CCIdentity, private readonly host: string, private readonly model: string) {}
  async connect() {
    const health = await this.healthCheck();
    if (!health.healthy) throw new Error("ADAPTER_UNAVAILABLE");
  }
  async disconnect() {}
  async healthCheck() {
    const started = Date.now();
    try {
      const response = await fetch(`${this.host.replace(/\/$/, "")}/api/tags`, { signal: AbortSignal.timeout(4000) });
      return { healthy: response.ok, latencyMs: Date.now() - started, detail: response.ok ? `${this.model} via Ollama` : `HTTP_${response.status}` };
    } catch (error) {
      return { healthy: false, latencyMs: Date.now() - started, detail: String(error) };
    }
  }
  async getIdentity() { return this.identity; }
  async getCapabilities() { return this.identity.capabilities; }
  async send(input: CCInput): Promise<CCOutput> {
    const response = await fetch(`${this.host.replace(/\/$/, "")}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: this.model, stream: false, messages: asChatMessages(input) })
    });
    if (!response.ok) throw new Error("ADAPTER_UNAVAILABLE");
    const data = await response.json() as { message?: { content?: string }; eval_count?: number };
    return { message: data.message?.content ?? "", metadata: { tokenUsage: data.eval_count } };
  }
  async sendStream(input: CCInput, onChunk: (chunk: CCStreamChunk) => void | Promise<void>): Promise<CCOutput> {
    const started = Date.now();
    const response = await fetch(`${this.host.replace(/\/$/, "")}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: this.model, stream: true, messages: asChatMessages(input) })
    });
    if (!response.ok || !response.body) throw new Error("ADAPTER_UNAVAILABLE");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let message = "";
    let tokenUsage: number | undefined;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const row = JSON.parse(line) as { message?: { content?: string }; eval_count?: number };
        const text = row.message?.content ?? "";
        if (text) {
          message += text;
          await onChunk({ type: "text", content: text });
        }
        if (typeof row.eval_count === "number") tokenUsage = row.eval_count;
      }
    }
    return { message, metadata: { latencyMs: Date.now() - started, tokenUsage } };
  }
}

export class OpenAICompatibleAdapter implements CCAdapter {
  readonly adapterType = "openai-compatible";
  constructor(private readonly identity: CCIdentity, private readonly baseUrl: string, private readonly apiKey: string, private readonly model: string) {}
  async connect() {
    const health = await this.healthCheck();
    if (!health.healthy) throw new Error("ADAPTER_UNAVAILABLE");
  }
  async disconnect() {}
  async healthCheck() {
    return { healthy: Boolean(this.baseUrl && this.apiKey && this.model), detail: this.model || "model not configured" };
  }
  async getIdentity() { return this.identity; }
  async getCapabilities() { return this.identity.capabilities; }
  async send(input: CCInput): Promise<CCOutput> {
    const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model: this.model, messages: asChatMessages(input) })
    });
    if (!response.ok) throw new Error("ADAPTER_UNAVAILABLE");
    const data = await response.json() as { choices?: Array<{ message?: { content?: string } }>; usage?: { total_tokens?: number } };
    return { message: data.choices?.[0]?.message?.content ?? "", metadata: { tokenUsage: data.usage?.total_tokens } };
  }
  async sendStream(input: CCInput, onChunk: (chunk: CCStreamChunk) => void | Promise<void>): Promise<CCOutput> {
    const started = Date.now();
    const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model: this.model, stream: true, messages: asChatMessages(input) })
    });
    if (!response.ok || !response.body) throw new Error("ADAPTER_UNAVAILABLE");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let message = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        const row = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: string } }> };
        const text = row.choices?.[0]?.delta?.content ?? "";
        if (text) {
          message += text;
          await onChunk({ type: "text", content: text });
        }
      }
    }
    return { message, metadata: { latencyMs: Date.now() - started } };
  }
}
