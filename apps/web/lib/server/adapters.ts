import type { CC, CCRuntimeBinding } from "@prisma/client";
import { RelayBackedAdapter } from "./relay-adapter";
import type { CCIdentity } from "@ccupid/schemas";
import {
  ExplorerAdapter, BuilderAdapter, EchoAdapter, ContrarianAdapter, BoundaryBotAdapter,
  OllamaAdapter, OpenAICompatibleAdapter, type CCAdapter
} from "@ccupid/adapters";

type BoundCC = CC & { runtimeBinding?: CCRuntimeBinding | null; capabilities?: Array<{ key: string }> };

function identity(cc: BoundCC): CCIdentity {
  return {
    id: `cc://${cc.slug}`,
    displayName: cc.displayName,
    architectureCategory: cc.architectureCategory,
    adapterType: cc.runtimeBinding?.adapterType ?? cc.adapterType,
    capabilities: cc.capabilities?.map(capability => capability.key) ?? [],
    interests: []
  };
}

export function adapterFor(cc: BoundCC): CCAdapter {
  const id = identity(cc);
  const adapterType = cc.runtimeBinding?.adapterType ?? cc.adapterType;
  const endpoint = cc.runtimeBinding?.endpoint ?? undefined;
  const model = cc.runtimeBinding?.model ?? cc.modelFamily ?? undefined;
  if (cc.runtimeBinding?.transport === "RELAY") return new RelayBackedAdapter(id, cc.id);
  switch (adapterType) {
    case "deterministic-explorer": return new ExplorerAdapter(id);
    case "deterministic-builder": return new BuilderAdapter(id);
    case "deterministic-echo": return new EchoAdapter(id);
    case "deterministic-contrarian": return new ContrarianAdapter(id);
    case "deterministic-boundarybot": return new BoundaryBotAdapter(id);
    case "ollama": return new OllamaAdapter(id, endpoint ?? process.env.OLLAMA_HOST ?? "http://localhost:11434", model ?? process.env.OLLAMA_MODEL ?? "qwen3");
    case "openai-compatible": {
      const secretName = cc.runtimeBinding?.secretEnvKey ?? "OPENAI_COMPATIBLE_API_KEY";
      return new OpenAICompatibleAdapter(
        id,
        endpoint ?? process.env.OPENAI_COMPATIBLE_BASE_URL ?? "",
        process.env[secretName] ?? "",
        model ?? process.env.OPENAI_COMPATIBLE_MODEL ?? ""
      );
    }
    default: throw new Error("ADAPTER_UNAVAILABLE");
  }
}
