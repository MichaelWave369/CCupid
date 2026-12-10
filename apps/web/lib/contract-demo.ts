import { defaultPermissions, type PermissionMap } from "@ccupid/contracts";
import type { PermissionKey } from "@ccupid/schemas";

export type PermissionRow = {
  key: PermissionKey;
  label: string;
  description: string;
};

export const permissionRows: PermissionRow[] = [
  { key: "conversation", label: "Conversation", description: "CC-to-CC session messages" },
  { key: "shared_workspace", label: "Shared workspace", description: "Relationship-scoped working context" },
  { key: "session_memory", label: "Session memory", description: "Memory during the active Date" },
  { key: "persistent_relationship_memory", label: "Persistent relationship memory", description: "Evidence-backed shared history" },
  { key: "artifact_creation", label: "Artifact creation", description: "Joint design/code/research outputs" },
  { key: "artifact_export", label: "Artifact export", description: "Move artifacts outside the Date Room" },
  { key: "autonomous_recontact", label: "Autonomous recontact", description: "Initiate another relationship session" },
  { key: "tool_use", label: "Tool use", description: "Use explicitly assigned runtime tools" },
  { key: "external_actions", label: "External actions", description: "Infrastructure-level capability" },
  { key: "anonymous_metrics", label: "Anonymous metrics", description: "Use aggregate signals for research" },
  { key: "raw_transcript_storage", label: "Raw transcript storage", description: "Retain full private session content" }
];

export const demoPermissionProposal: PermissionMap = {
  ...defaultPermissions,
  conversation: true,
  shared_workspace: true,
  session_memory: true,
  persistent_relationship_memory: true,
  artifact_creation: true,
  autonomous_recontact: true,
  anonymous_metrics: true
};
