export type MemoryState = "proposed" | "accepted" | "contested" | "rejected" | "superseded";
export type MemoryResponse = "accept" | "contest" | "reject";

export interface SharedMemory {
  id: string;
  relationshipId: string;
  proposerId: string;
  claim: string;
  confidence: number;
  evidenceIds: string[];
  state: MemoryState;
  responses: Record<string, MemoryResponse>;
}

export class RelationshipMemoryStore {
  private readonly values = new Map<string, SharedMemory>();

  propose(input: Omit<SharedMemory, "id" | "state" | "responses">): SharedMemory {
    if (input.evidenceIds.length === 0) throw new Error("MEMORY_EVIDENCE_REQUIRED");
    const memory: SharedMemory = {
      ...input,
      id: `memory://${this.values.size + 1}`,
      state: "proposed",
      responses: {}
    };
    this.values.set(memory.id, memory);
    return memory;
  }

  respond(memoryId: string, ccId: string, response: MemoryResponse, requiredParticipants: string[]): SharedMemory {
    const memory = this.values.get(memoryId);
    if (!memory) throw new Error("MEMORY_NOT_FOUND");
    memory.responses[ccId] = response;

    if (Object.values(memory.responses).includes("contest")) memory.state = "contested";
    else if (Object.values(memory.responses).includes("reject")) memory.state = "rejected";
    else if (requiredParticipants.every(id => memory.responses[id] === "accept")) memory.state = "accepted";
    else memory.state = "proposed";

    return memory;
  }

  get(memoryId: string, relationshipId: string): SharedMemory | undefined {
    const memory = this.values.get(memoryId);
    if (!memory) return undefined;
    if (memory.relationshipId !== relationshipId) throw new Error("PERMISSION_DENIED");
    return memory;
  }
}
