import { beforeEach, describe, expect, it, vi } from "vitest";
import { listDocumentBranches, resolveDocumentBranch } from "@/src/lib/documents/branches";

const fakeDb = vi.hoisted(() => {
  const prisma = {
    branch: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
  };

  return { prisma };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

describe("document branches", () => {
  beforeEach(() => {
    fakeDb.prisma.branch.findFirst.mockReset();
    fakeDb.prisma.branch.findMany.mockReset();
  });

  it("resolves a branch by id or name for a document", async () => {
    fakeDb.prisma.branch.findFirst.mockResolvedValueOnce({
      id: "branch_1",
      name: "draft",
      status: "active",
    });

    await expect(resolveDocumentBranch({
      documentId: "doc_1",
      branchIdOrName: "draft",
    })).resolves.toEqual({
      id: "branch_1",
      name: "draft",
      status: "active",
    });

    expect(fakeDb.prisma.branch.findFirst).toHaveBeenCalledWith({
      where: {
        documentId: "doc_1",
        OR: [
          { id: "draft" },
          { name: "draft" },
        ],
      },
    });
  });

  it("returns ordered branch rows with owner and commit metadata", async () => {
    const createdAt = new Date("2026-06-19T08:00:00.000Z");
    const updatedAt = new Date("2026-06-20T08:00:00.000Z");
    fakeDb.prisma.branch.findMany.mockResolvedValueOnce([
      {
        id: "branch_1",
        name: "draft",
        ownerUserId: "user_1",
        owner: {
          id: "user_1",
          name: "Li Ming",
          email: "li@example.com",
        },
        status: "active",
        headCommit: "abc123",
        baseCommit: "base123",
        createdAt,
        updatedAt,
      },
    ]);

    await expect(listDocumentBranches(" doc_1 ")).resolves.toEqual([
      {
        id: "branch_1",
        name: "draft",
        owner: {
          id: "user_1",
          name: "Li Ming",
          email: "li@example.com",
        },
        status: "active",
        headCommit: "abc123",
        baseCommit: "base123",
        createdAt: "2026-06-19T08:00:00.000Z",
        updatedAt: "2026-06-20T08:00:00.000Z",
      },
    ]);

    expect(fakeDb.prisma.branch.findMany).toHaveBeenCalledWith({
      where: { documentId: "doc_1" },
      select: {
        id: true,
        name: true,
        owner: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        status: true,
        headCommit: true,
        baseCommit: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: [
        { status: "asc" },
        { updatedAt: "desc" },
        { name: "asc" },
      ],
    });
  });

  it("returns no branch rows when the document id is blank", async () => {
    await expect(listDocumentBranches("   ")).resolves.toEqual([]);
    expect(fakeDb.prisma.branch.findMany).not.toHaveBeenCalled();
  });
});
