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

import { canDevUserEditAgentSection } from "@/src/lib/agent/permissions";

beforeEach(() => {
  fakeDb.reset();
  fakeDb.prisma.document.findFirst.mockResolvedValue(null);
  fakeDb.prisma.branch.findFirst.mockResolvedValue(null);
  fakeDb.prisma.teamMembership.findMany.mockResolvedValue([]);
});

describe("canDevUserEditAgentSection", () => {
  it("does not grant document admin dynamically when permission grants are configured", async () => {
    fakeDb.prisma.permissionGrant.findFirst.mockResolvedValue({ id: "grant_for_someone" });
    fakeDb.prisma.permissionGrant.findMany.mockResolvedValue([]);

    await expect(canDevUserEditAgentSection({
      userId: "u1",
      documentId: "doc_1",
      sectionId: "sec_1",
      branchId: "branch_1",
    })).resolves.toBe(false);
  });

  it("keeps the explicit no-grants dev fallback for local MVP setups", async () => {
    fakeDb.prisma.permissionGrant.findFirst.mockResolvedValue(null);

    await expect(canDevUserEditAgentSection({
      userId: "dev-user-admin",
      documentId: "doc_1",
      sectionId: "sec_1",
    })).resolves.toBe(true);
  });
});
