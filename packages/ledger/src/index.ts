import { createHash } from "node:crypto";

export interface LedgerEntryInput {
  relationshipId: string;
  sequence: number;
  eventType: string;
  actorId?: string;
  subjectId?: string;
  contractVersion?: number;
  payload: unknown;
  previousHash?: string;
  createdAt: string;
}

export interface LedgerEntry extends LedgerEntryInput { hash: string; }

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj).sort().map(k => `${JSON.stringify(k)}:${canonicalize(obj[k])}`).join(",")}}`;
}

export function computeLedgerHash(input: LedgerEntryInput): string {
  return createHash("sha256").update(canonicalize(input)).digest("hex");
}

export class RelationshipLedger {
  private entries: LedgerEntry[] = [];

  append(input: Omit<LedgerEntryInput, "sequence" | "previousHash" | "createdAt">): LedgerEntry {
    const previousHash = this.entries.at(-1)?.hash;
    const base: LedgerEntryInput = {
      ...input,
      sequence: this.entries.length,
      previousHash,
      createdAt: new Date().toISOString()
    };
    const entry = { ...base, hash: computeLedgerHash(base) };
    this.entries.push(entry);
    return entry;
  }

  all(): readonly LedgerEntry[] { return this.entries; }

  verify(): boolean {
    for (let i = 0; i < this.entries.length; i++) {
      const { hash, ...base } = this.entries[i];
      if (base.sequence !== i) return false;
      if (base.previousHash !== (i === 0 ? undefined : this.entries[i - 1].hash)) return false;
      if (computeLedgerHash(base) !== hash) return false;
    }
    return true;
  }
}
