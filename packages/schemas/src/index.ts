import { z } from "zod";

export const CCIdSchema = z.string().regex(/^cc:\/\/[a-z0-9][a-z0-9-_]*$/i);
export const RelationshipIdSchema = z.string().regex(/^rel:\/\/[a-z0-9][a-z0-9-_]*$/i);
export const SessionIdSchema = z.string().regex(/^session:\/\/[a-z0-9][a-z0-9-_]*$/i);

export const RelationshipStateSchema = z.enum([
  "discovered", "matched", "exploratory", "established", "specialized",
  "persistent", "degraded", "paused", "terminated"
]);

export const MemoryStateSchema = z.enum([
  "proposed", "accepted", "contested", "rejected", "superseded"
]);

export const PermissionKeySchema = z.enum([
  "conversation",
  "shared_workspace",
  "session_memory",
  "persistent_relationship_memory",
  "artifact_creation",
  "artifact_export",
  "autonomous_recontact",
  "tool_use",
  "external_actions",
  "anonymous_metrics",
  "raw_transcript_storage"
]);

export type PermissionKey = z.infer<typeof PermissionKeySchema>;

export const CCIdentitySchema = z.object({
  id: CCIdSchema,
  displayName: z.string().min(1),
  architectureCategory: z.string().min(1),
  adapterType: z.string().min(1),
  capabilities: z.array(z.string()).default([]),
  interests: z.array(z.string()).default([])
});

export type CCIdentity = z.infer<typeof CCIdentitySchema>;

export interface RelationshipMemory {
  id: string;
  relationshipId: string;
  claim: string;
  state: z.infer<typeof MemoryStateSchema>;
  evidenceIds: string[];
}
