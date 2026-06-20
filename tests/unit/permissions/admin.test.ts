import { beforeEach, describe, expect, it, vi } from "vitest";

const fakeDb = vi.hoisted(() => {
  const grants: Array<{
    id: string;
    organizationId: string;
    principalType: string;
    principalId: string;
    action: string;
    scope: string;
    scopeId: string;
  }> = [];

  const prisma = {
    document: {
      findUnique: vi.fn(async ({ where }) => (
        where.id === "doc_1" ? { id: "doc_1", organizationId: "org_1" } : null
      )),
    },
    section: {
      findFirst: vi.fn(async ({ where }) => (
        where.documentId === "doc_1" && where.sectionId === "sec_1"
          ? { id: "row_sec_1" }
          : null
      )),
    },
    branch: {
      findFirst: vi.fn(async ({ where }) => (
        where.documentId === "doc_1" && where.id === "branch_1"
          ? { id: "branch_1" }
          : null
      )),
    },
    permissionGrant: {
      create: vi.fn(async ({ data }) => {
        const grant = {
          id: `grant_${grants.length + 1}`,
          ...data,
        };
        grants.push(grant);
        return grant;
      }),
      delete: vi.fn(async ({ where }) => {
        const index = grants.findIndex((grant) => grant.id === where.id);
        if (index === -1) {
          throw new Error("grant not found");
        }
        const [deleted] = grants.splice(index, 1);
        return deleted;
      }),
    },
    auditEvent: {
      create: vi.fn(async ({ data }) => ({
        id: `audit_${grants.length + 1}`,
        ...data,
        createdAt: new Date("2026-06-20T00:00:00.000Z"),
      })),
    },
  };

  return {
    grants,
    prisma,
    reset() {
      grants.length = 0;
      prisma.document.findUnique.mockClear();
      prisma.section.findFirst.mockClear();
      prisma.branch.findFirst.mockClear();
      prisma.permissionGrant.create.mockClear();
      prisma.permissionGrant.delete.mockClear();
      prisma.auditEvent.create.mockClear();
    },
  };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

import {
  createDocumentPermissionGrant,
  revokePermissionGrant,
} from "@/src/lib/permissions/admin";

beforeEach(() => {
  fakeDb.reset();
});

describe("permission admin service", () => {
  it("creates a section-level permission grant with a document-qualified scope id", async () => {
    await expect(createDocumentPermissionGrant({
      documentId: "doc_1",
      principalType: "user",
      principalId: "user_1",
      action: "edit",
      scope: "section",
      sectionId: "sec_1",
      actorUserId: "admin_1",
    })).resolves.toMatchObject({
      id: "grant_1",
      organizationId: "org_1",
      principalType: "user",
      principalId: "user_1",
      action: "edit",
      scope: "section",
      scopeId: "doc_1:sec_1",
    });
    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "org_1",
        documentId: "doc_1",
        userId: "admin_1",
        action: "permission.created",
        entityType: "permission_grant",
        entityId: "grant_1",
      }),
    });
  });

  it("revokes a permission grant", async () => {
    fakeDb.grants.push({
      id: "grant_1",
      organizationId: "org_1",
      principalType: "user",
      principalId: "user_1",
      action: "edit",
      scope: "section",
      scopeId: "doc_1:sec_1",
    });

    await expect(revokePermissionGrant("grant_1", { actorUserId: "admin_1" })).resolves.toMatchObject({
      id: "grant_1",
    });
    expect(fakeDb.grants).toEqual([]);
    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "org_1",
        userId: "admin_1",
        action: "permission.revoked",
        entityType: "permission_grant",
        entityId: "grant_1",
      }),
    });
  });
});
