import type { PermissionAction, PermissionScope } from "@/src/lib/domain/types";

export type PermissionPrincipalType = "user" | "team";

export interface PermissionGrantLike {
  principalType: PermissionPrincipalType;
  principalId: string;
  action: PermissionAction;
  scope: PermissionScope;
  scopeId: string;
}

export interface PermissionTarget {
  documentId: string;
  branchId?: string;
  sectionId?: string;
}

export interface CanPerformActionInput {
  userId: string;
  teamIds: string[];
  action: PermissionAction;
  target: PermissionTarget;
  grants: PermissionGrantLike[];
}

export function canPerformAction(input: CanPerformActionInput) {
  return input.grants.some((grant) => (
    principalMatches(grant, input.userId, input.teamIds)
    && actionMatches(grant.action, input.action)
    && scopeMatches(grant.scope, grant.scopeId, input.target)
  ));
}

function principalMatches(
  grant: PermissionGrantLike,
  userId: string,
  teamIds: string[],
) {
  if (grant.principalType === "user") {
    return grant.principalId === userId;
  }

  return teamIds.includes(grant.principalId);
}

function actionMatches(grantAction: PermissionAction, action: PermissionAction) {
  return grantAction === action || grantAction === "admin";
}

function scopeMatches(
  scope: PermissionScope,
  scopeId: string,
  target: PermissionTarget,
) {
  if (scope === "document") {
    return scopeId === target.documentId;
  }

  if (scope === "branch") {
    return scopeId === target.branchId;
  }

  return (
    target.sectionId !== undefined
    && scopeId === `${target.documentId}:${target.sectionId}`
  );
}
