import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@ccupid/database";

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj).sort().map(k => `${JSON.stringify(k)}:${canonicalize(obj[k])}`).join(",")}}`;
}

export async function appendLedger(input: {
  relationshipId: string; eventType: string; actorId?: string; subjectId?: string; contractVersion?: number; payload: unknown;
}) {
  return prisma.$transaction(async tx => {
    const previous = await tx.ledgerEntry.findFirst({ where: { relationshipId: input.relationshipId }, orderBy: { sequence: "desc" } });
    const sequence = (previous?.sequence ?? -1) + 1;
    const createdAt = new Date();
    const hashBase = {
      relationshipId: input.relationshipId, sequence, eventType: input.eventType,
      actorId: input.actorId ?? null, subjectId: input.subjectId ?? null,
      contractVersion: input.contractVersion ?? null, payload: input.payload,
      previousHash: previous?.hash ?? null, createdAt: createdAt.toISOString()
    };
    const hash = createHash("sha256").update(canonicalize(hashBase)).digest("hex");
    return tx.ledgerEntry.create({ data: {
      relationshipId: input.relationshipId, sequence, eventType: input.eventType,
      actorId: input.actorId, subjectId: input.subjectId, contractVersion: input.contractVersion,
      payload: input.payload as Prisma.InputJsonValue, previousHash: previous?.hash, hash, createdAt
    }});
  });
}

export async function verifyLedger(relationshipId: string) {
  const entries = await prisma.ledgerEntry.findMany({ where: { relationshipId }, orderBy: { sequence: "asc" } });
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.sequence !== i) return { valid: false, brokenAt: i, entries: entries.length };
    if ((e.previousHash ?? null) !== (i === 0 ? null : entries[i - 1].hash)) return { valid: false, brokenAt: i, entries: entries.length };
    const hashBase = { relationshipId: e.relationshipId, sequence: e.sequence, eventType: e.eventType, actorId: e.actorId ?? null, subjectId: e.subjectId ?? null, contractVersion: e.contractVersion ?? null, payload: e.payload, previousHash: e.previousHash ?? null, createdAt: e.createdAt.toISOString() };
    const expected = createHash("sha256").update(canonicalize(hashBase)).digest("hex");
    if (expected !== e.hash) return { valid: false, brokenAt: i, entries: entries.length };
  }
  return { valid: true, brokenAt: null, entries: entries.length };
}
