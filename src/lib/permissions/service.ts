import type { PermissionAction, PermissionScope } from "@/src/lib/domain/types";
import { prisma } from "@/src/lib/prisma";
import {
  canPerformAction,
  type PermissionGrantLike,
  type PermissionPrincipalType,
  type PermissionTarget,
} from "@/src/lib/permissions/permissions";

export type PermissionEvaluationReason =
  | "grant"
  | "owner"
  | "no_matching_grant"
  | "no_grants_configured"
  | "dev_fallback_no_grants";

export interface PermissionEvaluationInput {
  userId: string;
  action: PermissionAction;
  target: PermissionTarget;
  allowDevFallbackWhenNoGrants?: boolean;
}

export interface PermissionEvaluationResult {
  allowed: boolean;
  reason: PermissionEvaluationReason;
}

interface PermissionGrantRow {
  principalType: string;
  principalId: string;
  action: PermissionAction;
  scope: PermissionScope;
  scopeId: string;
}

export interface PermissionGrantRepository {
  hasAnyPermissionGrants(): Promise<boolean>;
  isDocumentOwner(input: { documentId: string; userId: string }): Promise<boolean>;
  isBranchOwner(input: {
    documentId: string;
    branchId: string;
    userId: string;
  }): Promise<boolean>;
  findTeamIdsForUser(userId: string): Promise<string[]>;
  findGrantsForUserAndTeams(input: {
    userId: string;
    teamIds: string[];
  }): Promise<PermissionGrantLike[]>;
}

export class PrismaPermissionGrantRepository implements PermissionGrantRepository {
  async hasAnyPermissionGrants() {
    const grant = await prisma.permissionGrant.findFirst({
      select: { id: true },
    });

    return grant !== null;
  }

  async isDocumentOwner(input: { documentId: string; userId: string }) {
    const document = await prisma.document.findFirst({
      where: {
        id: input.documentId,
        createdByUserId: input.userId,
      },
      select: { id: true },
    });

    return document !== null;
  }

  async isBranchOwner(input: { documentId: string; branchId: string; userId: string }) {
    const branch = await prisma.branch.findFirst({
      where: {
        id: input.branchId,
        documentId: input.documentId,
        ownerUserId: input.userId,
      },
      select: { id: true },
    });

    return branch !== null;
  }

  async findTeamIdsForUser(userId: string) {
    const memberships = await prisma.teamMembership.findMany({
      where: { userId },
      select: { teamId: true },
    });

    return memberships.map((membership) => membership.teamId);
  }

  async findGrantsForUserAndTeams(input: { userId: string; teamIds: string[] }) {
    const principals = [
      { principalType: "user", principalId: input.userId },
      ...(input.teamIds.length > 0
        ? [{ principalType: "team", principalId: { in: input.teamIds } }]
        : []),
    ];

    const grants = await prisma.permissionGrant.findMany({
      where: { OR: principals },
      select: {
        principalType: true,
        principalId: true,
        action: true,
        scope: true,
        scopeId: true,
      },
    });

    return grants.flatMap((grant) => toPermissionGrant(grant));
  }
}

export const prismaPermissionGrantRepository = new PrismaPermissionGrantRepository();

export async function evaluatePermission(
  input: PermissionEvaluationInput,
  repository: PermissionGrantRepository = prismaPermissionGrantRepository,
): Promise<PermissionEvaluationResult> {
  if (await isOwnerAllowed(input, repository)) {
    return { allowed: true, reason: "owner" };
  }

  const hasConfiguredGrants = await repository.hasAnyPermissionGrants();

  if (!hasConfiguredGrants) {
    return input.allowDevFallbackWhenNoGrants
      ? { allowed: true, reason: "dev_fallback_no_grants" }
      : { allowed: false, reason: "no_grants_configured" };
  }

  const teamIds = await repository.findTeamIdsForUser(input.userId);
  const grants = await repository.findGrantsForUserAndTeams({
    userId: input.userId,
    teamIds,
  });
  const allowed = canPerformAction({
    userId: input.userId,
    teamIds,
    action: input.action,
    target: input.target,
    grants,
  });

  return {
    allowed,
    reason: allowed ? "grant" : "no_matching_grant",
  };
}

async function isOwnerAllowed(
  input: PermissionEvaluationInput,
  repository: PermissionGrantRepository,
) {
  if (await repository.isDocumentOwner({
    documentId: input.target.documentId,
    userId: input.userId,
  })) {
    return true;
  }

  if (!input.target.branchId) {
    return false;
  }

  return repository.isBranchOwner({
    documentId: input.target.documentId,
    branchId: input.target.branchId,
    userId: input.userId,
  });
}

export class PermissionDeniedError extends Error {
  readonly status = 403;

  constructor(
    message: string,
    readonly evaluation: PermissionEvaluationResult,
  ) {
    super(message);
    this.name = "PermissionDeniedError";
  }
}

export async function requirePermission(
  input: PermissionEvaluationInput,
  repository: PermissionGrantRepository = prismaPermissionGrantRepository,
) {
  const evaluation = await evaluatePermission(input, repository);

  if (!evaluation.allowed) {
    throw new PermissionDeniedError("Permission denied", evaluation);
  }

  return evaluation;
}

function toPermissionGrant(grant: PermissionGrantRow): PermissionGrantLike[] {
  if (!isPermissionPrincipalType(grant.principalType)) {
    return [];
  }

  return [{
    principalType: grant.principalType,
    principalId: grant.principalId,
    action: grant.action,
    scope: grant.scope,
    scopeId: grant.scopeId,
  }];
}

function isPermissionPrincipalType(value: string): value is PermissionPrincipalType {
  return value === "user" || value === "team";
}
