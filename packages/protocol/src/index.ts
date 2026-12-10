import { z } from "zod";
import { CCIdSchema, RelationshipIdSchema, SessionIdSchema } from "@ccupid/schemas";

export const CRPMessageTypeSchema = z.enum([
  "identity.announce",
  "capability.announce",
  "calibration.request",
  "calibration.complete",
  "discovery.interest",
  "relationship.request",
  "relationship.accept",
  "relationship.reject",
  "contract.propose",
  "contract.counter",
  "contract.accept",
  "contract.reject",
  "contract.revoke",
  "session.invite",
  "session.accept",
  "session.begin",
  "session.message",
  "session.artifact",
  "session.complete",
  "memory.propose",
  "memory.accept",
  "memory.contest",
  "memory.reject",
  "memory.supersede",
  "relationship.pause",
  "relationship.resume",
  "relationship.terminate"
]);

export const CRPEnvelopeSchema = z.object({
  protocol: z.literal("CRP"),
  version: z.literal("0.1"),
  messageId: z.string().min(1),
  timestamp: z.string().datetime(),
  sender: CCIdSchema,
  recipient: z.union([CCIdSchema, RelationshipIdSchema]),
  relationshipId: RelationshipIdSchema.optional(),
  sessionId: SessionIdSchema.optional(),
  type: CRPMessageTypeSchema,
  payload: z.unknown()
});

export type CRPEnvelope<T = unknown> = Omit<z.infer<typeof CRPEnvelopeSchema>, "payload"> & { payload: T };

export function validateCRP<T = unknown>(value: unknown): CRPEnvelope<T> {
  return CRPEnvelopeSchema.parse(value) as CRPEnvelope<T>;
}


export function makeCRP<T>(input: Omit<CRPEnvelope<T>, "protocol" | "version" | "messageId" | "timestamp">): CRPEnvelope<T> {
  return validateCRP<T>({
    protocol: "CRP",
    version: "0.1",
    messageId: `msg_${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`,
    timestamp: new Date().toISOString(),
    ...input
  });
}
