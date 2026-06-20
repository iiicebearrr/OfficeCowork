import { beforeEach, describe, expect, it, vi } from "vitest";

const fakeDb = vi.hoisted(() => {
  const folders: Array<{
    id: string;
    organizationId: string;
    parentId: string | null;
    name: string;
    sortOrder: number;
    createdByUserId: string;
    createdAt: Date;
    updatedAt: Date;
    _count?: { documents: number; children: number };
  }> = [];
  const documents: Array<{
    id: string;
    organizationId: string;
    folderId: string | null;
    title: string;
    repoPath?: string | null;
    sortOrder: number;
    deletedAt?: Date | null;
    trashExpiresAt?: Date | null;
    createdAt: Date;
    updatedAt: Date;
    branches: Array<{ id: string; name: string; status: string; createdAt: Date }>;
    _count: { sections: number };
  }> = [];

  const prisma = {
    documentFolder: {
      create: vi.fn(async ({ data }) => {
        const now = new Date("2026-06-20T00:00:00.000Z");
        const folder = {
          id: `folder_${folders.length + 1}`,
          organizationId: data.organizationId,
          parentId: data.parentId ?? null,
          name: data.name,
          sortOrder: data.sortOrder ?? 0,
          createdByUserId: data.createdByUserId,
          createdAt: now,
          updatedAt: now,
        };
        folders.push(folder);
        return folder;
      }),
      findFirst: vi.fn(async ({ where }) => (
        folders.find((folder) => (
          folder.id === where.id
          && (where.organizationId === undefined || folder.organizationId === where.organizationId)
        )) ?? null
      )),
      findMany: vi.fn(async ({ where, include }) => folders
        .filter((folder) => folder.organizationId === where.organizationId)
        .map((folder) => ({
          ...folder,
          _count: {
            documents: documents.filter((document) => (
              document.folderId === folder.id
              && (
                include?._count?.select?.documents?.where?.deletedAt !== null
                || document.deletedAt == null
              )
            )).length,
            children: folders.filter((child) => child.parentId === folder.id).length,
          },
        }))),
      update: vi.fn(async ({ where, data }) => {
        const folder = folders.find((candidate) => candidate.id === where.id);
        if (!folder) {
          throw new Error("folder not found");
        }
        folder.parentId = data.parentId ?? null;
        if (typeof data.sortOrder === "number") {
          folder.sortOrder = data.sortOrder;
        }
        return folder;
      }),
    },
    document: {
      findMany: vi.fn(async ({ where }) => documents
        .filter((document) => (
          document.organizationId === where.organizationId
          && (where.deletedAt !== null || document.deletedAt == null)
        ))
        .map((document) => ({
          ...document,
          folder: document.folderId
            ? folders.find((folder) => folder.id === document.folderId) ?? null
            : null,
        }))),
      findUnique: vi.fn(async ({ where }) => documents.find((document) => document.id === where.id) ?? null),
      update: vi.fn(async ({ where, data }) => {
        const document = documents.find((candidate) => candidate.id === where.id);
        if (!document) {
          throw new Error("document not found");
        }
        document.folderId = data.folderId ?? null;
        if (typeof data.sortOrder === "number") {
          document.sortOrder = data.sortOrder;
        }
        return document;
      }),
    },
    auditEvent: {
      create: vi.fn(async ({ data }) => ({
        id: `audit_${data.entityId}`,
        ...data,
        createdAt: new Date("2026-06-20T00:00:00.000Z"),
      })),
    },
  };

  return {
    folders,
    documents,
    prisma,
    reset() {
      folders.length = 0;
      documents.length = 0;
      prisma.documentFolder.create.mockClear();
      prisma.documentFolder.findFirst.mockClear();
      prisma.documentFolder.findMany.mockClear();
      prisma.documentFolder.update.mockClear();
      prisma.document.findMany.mockClear();
      prisma.document.findUnique.mockClear();
      prisma.document.update.mockClear();
      prisma.auditEvent.create.mockClear();
    },
  };
});

const gitMock = vi.hoisted(() => {
  const files = new Map<string, string>();
  const simpleGit = vi.fn((repoPath: string) => ({
    raw: vi.fn(async (args: string[]) => {
      const spec = args[1] ?? "";
      const separatorIndex = spec.indexOf(":");
      const filePath = separatorIndex === -1 ? spec : spec.slice(separatorIndex + 1);
      const value = files.get(`${repoPath}:${filePath}`);
      if (value === undefined) {
        throw new Error(`missing git fixture ${repoPath}:${filePath}`);
      }
      return value;
    }),
  }));

  return {
    files,
    simpleGit,
    reset() {
      files.clear();
      simpleGit.mockClear();
    },
  };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

vi.mock("simple-git", () => ({
  default: gitMock.simpleGit,
}));

import {
  createDocumentFolder,
  listDocumentDirectory,
  moveDocumentFolder,
  moveDocumentToFolder,
} from "@/src/lib/documents/folders";

beforeEach(() => {
  fakeDb.reset();
  gitMock.reset();
});

describe("document folders", () => {
  it("creates folders and lists documents grouped by folder", async () => {
    const folder = await createDocumentFolder({
      organizationId: "org_1",
      createdByUserId: "u1",
      name: "Policies",
    });
    fakeDb.documents.push({
      id: "doc_1",
      organizationId: "org_1",
      folderId: folder.id,
      title: "Policy Manual",
      repoPath: null,
      sortOrder: 0,
      deletedAt: null,
      trashExpiresAt: null,
      createdAt: new Date("2026-06-20T00:00:00.000Z"),
      updatedAt: new Date("2026-06-20T00:00:00.000Z"),
      branches: [{
        id: "branch_1",
        name: "draft",
        status: "active",
        createdAt: new Date("2026-06-20T00:00:00.000Z"),
      }],
      _count: { sections: 3 },
    });

    await expect(listDocumentDirectory({ organizationId: "org_1" })).resolves.toMatchObject({
      folders: [{
        id: folder.id,
        name: "Policies",
        parentId: null,
        documentCount: 1,
      }],
      documents: [{
        id: "doc_1",
        title: "Policy Manual",
        folderId: folder.id,
        folderName: "Policies",
      }],
    });
    expect(fakeDb.prisma.documentFolder.findMany).toHaveBeenCalledWith(expect.objectContaining({
      orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }, { name: "asc" }, { id: "asc" }],
    }));
    expect(fakeDb.prisma.document.findMany).toHaveBeenCalledWith(expect.objectContaining({
      orderBy: [{ folderId: "asc" }, { sortOrder: "asc" }, { title: "asc" }, { id: "asc" }],
    }));
    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "org_1",
        userId: "u1",
        action: "folder.created",
        entityType: "document_folder",
        entityId: folder.id,
      }),
    });
  });

  it("moves a document only into folders from the same organization", async () => {
    fakeDb.folders.push({
      id: "folder_1",
      organizationId: "org_1",
      parentId: null,
      name: "Contracts",
      sortOrder: 0,
      createdByUserId: "u1",
      createdAt: new Date("2026-06-20T00:00:00.000Z"),
      updatedAt: new Date("2026-06-20T00:00:00.000Z"),
    });
    fakeDb.documents.push({
      id: "doc_1",
      organizationId: "org_1",
      folderId: null,
      title: "Agreement",
      repoPath: null,
      sortOrder: 0,
      deletedAt: null,
      trashExpiresAt: null,
      createdAt: new Date("2026-06-20T00:00:00.000Z"),
      updatedAt: new Date("2026-06-20T00:00:00.000Z"),
      branches: [],
      _count: { sections: 1 },
    });

    await expect(moveDocumentToFolder({
      documentId: "doc_1",
      folderId: "folder_1",
      sortOrder: 1000,
    })).resolves.toMatchObject({
      id: "doc_1",
      folderId: "folder_1",
      sortOrder: 1000,
    });
    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "org_1",
        documentId: "doc_1",
        action: "document.moved",
        entityType: "document",
        entityId: "doc_1",
      }),
    });
  });

  it("moves folders within the same organization hierarchy", async () => {
    fakeDb.folders.push(
      {
        id: "folder_1",
        organizationId: "org_1",
        parentId: null,
        name: "Contracts",
        sortOrder: 0,
        createdByUserId: "u1",
        createdAt: new Date("2026-06-20T00:00:00.000Z"),
        updatedAt: new Date("2026-06-20T00:00:00.000Z"),
      },
      {
        id: "folder_2",
        organizationId: "org_1",
        parentId: null,
        name: "Archive",
        sortOrder: 0,
        createdByUserId: "u1",
        createdAt: new Date("2026-06-20T00:00:00.000Z"),
        updatedAt: new Date("2026-06-20T00:00:00.000Z"),
      },
    );

    await expect(moveDocumentFolder({
      folderId: "folder_2",
      parentId: "folder_1",
      sortOrder: 1000,
      actorUserId: "u1",
    })).resolves.toMatchObject({
      id: "folder_2",
      parentId: "folder_1",
      sortOrder: 1000,
    });
    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "org_1",
        userId: "u1",
        action: "folder.moved",
        entityType: "document_folder",
        entityId: "folder_2",
      }),
    });
  });

  it("rejects moving a folder into its own descendant", async () => {
    fakeDb.folders.push(
      {
        id: "folder_1",
        organizationId: "org_1",
        parentId: null,
        name: "Parent",
        sortOrder: 0,
        createdByUserId: "u1",
        createdAt: new Date("2026-06-20T00:00:00.000Z"),
        updatedAt: new Date("2026-06-20T00:00:00.000Z"),
      },
      {
        id: "folder_2",
        organizationId: "org_1",
        parentId: "folder_1",
        name: "Child",
        sortOrder: 0,
        createdByUserId: "u1",
        createdAt: new Date("2026-06-20T00:00:00.000Z"),
        updatedAt: new Date("2026-06-20T00:00:00.000Z"),
      },
    );

    await expect(moveDocumentFolder({
      folderId: "folder_1",
      parentId: "folder_2",
    })).rejects.toThrow("folder cannot be moved into its descendant");
  });

  it("does not expose merged branches as editable directory branches", async () => {
    fakeDb.documents.push({
      id: "doc_1",
      organizationId: "org_1",
      folderId: null,
      title: "Merged Agreement",
      repoPath: null,
      sortOrder: 0,
      deletedAt: null,
      trashExpiresAt: null,
      createdAt: new Date("2026-06-20T00:00:00.000Z"),
      updatedAt: new Date("2026-06-20T00:00:00.000Z"),
      branches: [
        {
          id: "branch_main",
          name: "main",
          status: "active",
          createdAt: new Date("2026-06-20T00:00:00.000Z"),
        },
        {
          id: "branch_draft",
          name: "draft",
          status: "merged",
          createdAt: new Date("2026-06-20T00:01:00.000Z"),
        },
      ],
      _count: { sections: 1 },
    });

    await expect(listDocumentDirectory({ organizationId: "org_1" })).resolves.toMatchObject({
      documents: [{
        id: "doc_1",
        editableBranch: null,
      }],
    });
  });

  it("excludes documents that have been moved to trash from directory results and folder counts", async () => {
    fakeDb.folders.push({
      id: "folder_1",
      organizationId: "org_1",
      parentId: null,
      name: "Contracts",
      sortOrder: 0,
      createdByUserId: "u1",
      createdAt: new Date("2026-06-20T00:00:00.000Z"),
      updatedAt: new Date("2026-06-20T00:00:00.000Z"),
    });
    fakeDb.documents.push(
      {
        id: "doc_active",
        organizationId: "org_1",
        folderId: "folder_1",
        title: "Active Agreement",
        repoPath: null,
        sortOrder: 0,
        deletedAt: null,
        trashExpiresAt: null,
        createdAt: new Date("2026-06-20T00:00:00.000Z"),
        updatedAt: new Date("2026-06-20T00:00:00.000Z"),
        branches: [],
        _count: { sections: 1 },
      },
      {
        id: "doc_trashed",
        organizationId: "org_1",
        folderId: "folder_1",
        title: "Trashed Agreement",
        repoPath: null,
        sortOrder: 1,
        deletedAt: new Date("2026-06-20T00:00:00.000Z"),
        trashExpiresAt: new Date("2026-06-27T00:00:00.000Z"),
        createdAt: new Date("2026-06-19T00:00:00.000Z"),
        updatedAt: new Date("2026-06-20T00:00:00.000Z"),
        branches: [],
        _count: { sections: 1 },
      },
    );

    await expect(listDocumentDirectory({ organizationId: "org_1" })).resolves.toMatchObject({
      folders: [{
        id: "folder_1",
        documentCount: 1,
      }],
      documents: [{
        id: "doc_active",
      }],
    });
  });

  it("returns a readable Markdown preview summary for directory documents", async () => {
    const manifest = {
      schemaVersion: 1,
      documentId: "doc_1",
      title: "Security Policy",
      sections: [
        {
          id: "sec_1",
          title: "Access Rules",
          level: 1,
          filename: "access-rules.md",
          titlePath: ["Access Rules"],
        },
        {
          id: "sec_2",
          title: "Audit Trail",
          level: 2,
          filename: "audit-trail.md",
          titlePath: ["Access Rules", "Audit Trail"],
        },
      ],
      assets: [],
    };
    gitMock.files.set("/repo/doc_1:document.json", JSON.stringify(manifest));
    gitMock.files.set(
      "/repo/doc_1:sections/access-rules.md",
      "# Access Rules\n\nOnly approved reviewers may edit contract sections.\n\n- Keep comments actionable.\n",
    );
    gitMock.files.set(
      "/repo/doc_1:sections/audit-trail.md",
      "## Audit Trail\n\nEvery change keeps branch, author, and timestamp context.\n",
    );
    fakeDb.documents.push({
      id: "doc_1",
      organizationId: "org_1",
      folderId: null,
      title: "Security Policy",
      repoPath: "/repo/doc_1",
      sortOrder: 0,
      deletedAt: null,
      trashExpiresAt: null,
      createdAt: new Date("2026-06-20T00:00:00.000Z"),
      updatedAt: new Date("2026-06-20T00:00:00.000Z"),
      branches: [{
        id: "branch_1",
        name: "draft",
        status: "active",
        createdAt: new Date("2026-06-20T00:00:00.000Z"),
      }],
      _count: { sections: 2 },
    });

    await expect(listDocumentDirectory({ organizationId: "org_1" })).resolves.toMatchObject({
      documents: [{
        id: "doc_1",
        wordCount: 22,
        preview: {
          branchName: "draft",
          isEmpty: false,
          text: expect.stringContaining("Only approved reviewers may edit contract sections."),
        },
      }],
    });
  });
});
