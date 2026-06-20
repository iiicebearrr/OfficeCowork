import { canPerformAction } from "@/src/lib/permissions/permissions";

export interface AgentSectionPermissionInput {
  userId: string;
  documentId: string;
  sectionId: string;
  branchId?: string;
}

export type AgentSectionPermissionChecker = (
  input: AgentSectionPermissionInput,
) => boolean | Promise<boolean>;

export const canDevUserEditAgentSection: AgentSectionPermissionChecker = ({
  userId,
  documentId,
  sectionId,
  branchId,
}) => canPerformAction({
  userId,
  teamIds: [],
  action: "edit",
  target: { documentId, branchId, sectionId },
  grants: [{
    principalType: "user",
    principalId: userId,
    action: "admin",
    scope: "document",
    scopeId: documentId,
  }],
});
