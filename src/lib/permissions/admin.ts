import type { PermissionAction, PermissionScope } from "@/src/lib/domain/types";
import { recordAuditEvent } from "@/src/lib/admin/audit-service";
import { prisma } from "@/src/lib/prisma";
import type { PermissionPrincipalType } from "@/src/lib/permissions/permissions";

export class PermissionAdminError extends Error {
  constructor(message: string, readonly status: 400 | 404 = 400) {
    super(message);
    this.name = "PermissionAdminError";
  }
}

export interface CreateDocumentPermissionGrantInput {
  documentId: string;
  principalType: PermissionPrincipalType;
  principalId: string;
  action: PermissionAction;
  scope: PermissionScope;
  branchId?: string | null;
  sectionId?: string | null;
  actorUserId?: string | null;
}

export async function createDocumentPermissionGrant(
  input: CreateDocumentPermissionGrantInput,
) {
  const documentId = input.documentId.trim();
  const principalId = input.principalId.trim();

  if (!documentId) {
    throw new PermissionAdminError("documentId is required");
  }

  if (!principalId) {
    throw new PermissionAdminError("principalId is required");
  }

  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: { id: true, organizationId: true },
  });

  if (!document) {
    throw new PermissionAdminError("document not found", 404);
  }

  const scopeId = await resolveScopeId({
    documentId,
    scope: input.scope,
    branchId: input.branchId,
    sectionId: input.sectionId,
  });

  const grant = await prisma.permissionGrant.create({
    data: {
      organizationId: document.organizationId,
      principalType: input.principalType,
      principalId,
      action: input.action,
      scope: input.scope,
      scopeId,
    },
  });

  await recordAuditEvent({
    organizationId: document.organizationId,
    documentId,
    userId: input.actorUserId ?? null,
    action: "permission.created",
    entityType: "permission_grant",
    entityId: grant.id,
    metadata: {
      principalType: input.principalType,
      principalId,
      action: input.action,
      scope: input.scope,
      scopeId,
    },
  });

  return grant;
}

export async function revokePermissionGrant(
  grantId: string,
  options: { actorUserId?: string | null } = {},
) {
  const id = grantId.trim();

  if (!id) {
    throw new PermissionAdminError("grantId is required");
  }

  const grant = await prisma.permissionGrant.delete({
    where: { id },
  });

  await recordAuditEvent({
    organizationId: grant.organizationId,
    userId: options.actorUserId ?? null,
    action: "permission.revoked",
    entityType: "permission_grant",
    entityId: grant.id,
    metadata: {
      principalType: grant.principalType,
      principalId: grant.principalId,
      action: grant.action,
      scope: grant.scope,
      scopeId: grant.scopeId,
    },
  });

  return grant;
}

export async function loadDocumentPermissionAdminData(documentId: string) {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      sections: { orderBy: { orderIndex: "asc" } },
      branches: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!document) {
    throw new PermissionAdminError("document not found", 404);
  }

  const sectionScopeIds = document.sections.map((section) => (
    `${document.id}:${section.sectionId}`
  ));
  const branchIds = document.branches.map((branch) => branch.id);
  const [users, teams, grants] = await Promise.all([
    prisma.user.findMany({ orderBy: { name: "asc" } }),
    prisma.team.findMany({
      where: { organizationId: document.organizationId },
      orderBy: { name: "asc" },
    }),
    prisma.permissionGrant.findMany({
      where: {
        organizationId: document.organizationId,
        OR: [
          { scope: "document", scopeId: document.id },
          ...(branchIds.length > 0 ? [{ scope: "branch" as const, scopeId: { in: branchIds } }] : []),
          ...(sectionScopeIds.length > 0
            ? [{ scope: "section" as const, scopeId: { in: sectionScopeIds } }]
            : []),
        ],
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return {
    document,
    users,
    teams,
    grants,
  };
}

async function resolveScopeId(input: {
  documentId: string;
  scope: PermissionScope;
  branchId?: string | null;
  sectionId?: string | null;
}) {
  if (input.scope === "document") {
    return input.documentId;
  }

  if (input.scope === "branch") {
    const branchId = input.branchId?.trim();
    if (!branchId) {
      throw new PermissionAdminError("branchId is required for branch grants");
    }

    const branch = await prisma.branch.findFirst({
      where: {
        id: branchId,
        documentId: input.documentId,
      },
      select: { id: true },
    });

    if (!branch) {
      throw new PermissionAdminError("branch not found", 404);
    }

    return branch.id;
  }

  const sectionId = input.sectionId?.trim();
  if (!sectionId) {
    throw new PermissionAdminError("sectionId is required for section grants");
  }

  const section = await prisma.section.findFirst({
    where: {
      documentId: input.documentId,
      sectionId,
    },
    select: { id: true },
  });

  if (!section) {
    throw new PermissionAdminError("section not found", 404);
  }

  return `${input.documentId}:${sectionId}`;
}
