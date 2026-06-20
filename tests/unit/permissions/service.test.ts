import { beforeEach, describe, expect, it, vi } from "vitest";

const fakeDb = vi.hoisted(() => {
  const prisma = {
    document: {
      findFirst: vi.fn(),
    },
    branch: {
      findFirst: vi.fn(),
    },
    teamMembership: {
      findMany: vi.fn(),
    },
    permissionGrant: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
  };

  return {
    prisma,
    reset() {
      prisma.document.findFirst.mockReset();
      prisma.branch.findFirst.mockReset();
      prisma.teamMembership.findMany.mockReset();
      prisma.permissionGrant.findFirst.mockReset();
      prisma.permissionGrant.findMany.mockReset();
    },
  };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

import {
  evaluatePermission,
  PermissionDeniedError,
  requirePermission,
} from "@/src/lib/permissions/service";

beforeEach(() => {
  fakeDb.reset();
  fakeDb.prisma.document.findFirst.mockResolvedValue(null);
  fakeDb.prisma.branch.findFirst.mockResolvedValue(null);
  fakeDb.prisma.permissionGrant.findFirst.mockResolvedValue({ id: "grant_1" });
  fakeDb.prisma.teamMembership.findMany.mockResolvedValue([]);
  fakeDb.prisma.permissionGrant.findMany.mockResolvedValue([]);
});

describe("evaluatePermission", () => {
  it("allows a direct user grant loaded from Prisma", async () => {
    fakeDb.prisma.permissionGrant.findMany.mockResolvedValue([{
      principalType: "user",
      principalId: "u1",
      action: "edit",
      scope: "section",
      scopeId: "doc_1:sec_1",
    }]);

    await expect(evaluatePermission({
      userId: "u1",
      action: "edit",
      target: { documentId: "doc_1", sectionId: "sec_1" },
    })).resolves.toEqual({
      allowed: true,
      reason: "grant",
    });

    expect(fakeDb.prisma.permissionGrant.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { principalType: "user", principalId: "u1" },
        ],
      },
      select: {
        principalType: true,
        principalId: true,
        action: true,
        scope: true,
        scopeId: true,
      },
    });
  });

  it("allows a team grant loaded through user memberships", async () => {
    fakeDb.prisma.teamMembership.findMany.mockResolvedValue([
      { teamId: "team_1" },
    ]);
    fakeDb.prisma.permissionGrant.findMany.mockResolvedValue([{
      principalType: "team",
      principalId: "team_1",
      action: "review",
      scope: "branch",
      scopeId: "branch_1",
    }]);

    await expect(evaluatePermission({
      userId: "u1",
      action: "review",
      target: { documentId: "doc_1", branchId: "branch_1" },
    })).resolves.toEqual({
      allowed: true,
      reason: "grant",
    });

    expect(fakeDb.prisma.teamMembership.findMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
      select: { teamId: true },
    });
    expect(fakeDb.prisma.permissionGrant.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { principalType: "user", principalId: "u1" },
          { principalType: "team", principalId: { in: ["team_1"] } },
        ],
      },
      select: {
        principalType: true,
        principalId: true,
        action: true,
        scope: true,
        scopeId: true,
      },
    });
  });

  it("uses the explicit dev fallback only when no grants are configured", async () => {
    fakeDb.prisma.permissionGrant.findFirst.mockResolvedValue(null);

    await expect(evaluatePermission({
      userId: "dev-user-admin",
      action: "edit",
      target: { documentId: "doc_1", sectionId: "sec_1" },
      allowDevFallbackWhenNoGrants: true,
    })).resolves.toEqual({
      allowed: true,
      reason: "dev_fallback_no_grants",
    });

    expect(fakeDb.prisma.teamMembership.findMany).not.toHaveBeenCalled();
    expect(fakeDb.prisma.permissionGrant.findMany).not.toHaveBeenCalled();
  });

  it("denies when no grants exist and dev fallback is not explicitly enabled", async () => {
    fakeDb.prisma.permissionGrant.findFirst.mockResolvedValue(null);

    await expect(evaluatePermission({
      userId: "u1",
      action: "edit",
      target: { documentId: "doc_1" },
    })).resolves.toEqual({
      allowed: false,
      reason: "no_grants_configured",
    });
  });

  it("allows a document creator to administer their own document even when unrelated grants exist", async () => {
    fakeDb.prisma.document.findFirst.mockResolvedValue({ id: "doc_1" });

    await expect(evaluatePermission({
      userId: "u1",
      action: "merge",
      target: { documentId: "doc_1" },
    })).resolves.toEqual({
      allowed: true,
      reason: "owner",
    });

    expect(fakeDb.prisma.document.findFirst).toHaveBeenCalledWith({
      where: {
        id: "doc_1",
        createdByUserId: "u1",
      },
      select: { id: true },
    });
  });

  it("allows a branch owner to edit their branch even when no explicit grant matches", async () => {
    fakeDb.prisma.branch.findFirst.mockResolvedValue({ id: "branch_1" });

    await expect(evaluatePermission({
      userId: "u1",
      action: "edit",
      target: { documentId: "doc_1", branchId: "branch_1", sectionId: "sec_1" },
    })).resolves.toEqual({
      allowed: true,
      reason: "owner",
    });

    expect(fakeDb.prisma.branch.findFirst).toHaveBeenCalledWith({
      where: {
        id: "branch_1",
        documentId: "doc_1",
        ownerUserId: "u1",
      },
      select: { id: true },
    });
  });
});

describe("requirePermission", () => {
  it("throws a permission error when the loaded grants do not allow the action", async () => {
    await expect(requirePermission({
      userId: "u1",
      action: "merge",
      target: { documentId: "doc_1" },
    })).rejects.toBeInstanceOf(PermissionDeniedError);
  });
});
