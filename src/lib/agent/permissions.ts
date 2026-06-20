import {
  PermissionDeniedError,
  requirePermission,
} from "@/src/lib/permissions/service";

export interface AgentSectionPermissionInput {
  userId: string;
  documentId: string;
  sectionId: string;
  branchId?: string;
}

export type AgentSectionPermissionChecker = (
  input: AgentSectionPermissionInput,
) => boolean | Promise<boolean>;

export const canDevUserEditAgentSection: AgentSectionPermissionChecker = async ({
  userId,
  documentId,
  sectionId,
  branchId,
}) => {
  try {
    await requirePermission({
      userId,
      action: "edit",
      target: { documentId, branchId, sectionId },
      allowDevFallbackWhenNoGrants: true,
    });

    return true;
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      return false;
    }

    throw error;
  }
};
