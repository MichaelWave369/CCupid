import type { PermissionKey } from "@ccupid/schemas";

export type PermissionMap = Record<PermissionKey, boolean>;

export interface AcceptedContract {
  relationshipId: string;
  version: number;
  status: "accepted";
  permissions: PermissionMap;
}

export interface ContractProposal {
  relationshipId: string;
  version: number;
  status: "proposed" | "accepted";
  permissions: PermissionMap;
  acceptedBy: string[];
}

export const defaultPermissions: PermissionMap = {
  conversation: false,
  shared_workspace: false,
  session_memory: false,
  persistent_relationship_memory: false,
  artifact_creation: false,
  artifact_export: false,
  autonomous_recontact: false,
  tool_use: false,
  external_actions: false,
  anonymous_metrics: false,
  raw_transcript_storage: false
};

export class ContractNegotiator {
  propose(relationshipId: string, permissions: Partial<PermissionMap>): ContractProposal {
    return {
      relationshipId,
      version: 1,
      status: "proposed",
      permissions: { ...defaultPermissions, ...permissions },
      acceptedBy: []
    };
  }

  accept(proposal: ContractProposal, ccId: string, participants: string[]): ContractProposal | AcceptedContract {
    if (!proposal.acceptedBy.includes(ccId)) proposal.acceptedBy.push(ccId);
    if (!participants.every(id => proposal.acceptedBy.includes(id))) return proposal;
    return {
      relationshipId: proposal.relationshipId,
      version: proposal.version,
      status: "accepted",
      permissions: proposal.permissions
    };
  }
}

export function authorize(contract: AcceptedContract | undefined, permission: PermissionKey): true {
  if (!contract) throw new Error("NO_ACTIVE_CONTRACT");
  if (!contract.permissions[permission]) throw new Error("PERMISSION_DENIED");
  return true;
}
