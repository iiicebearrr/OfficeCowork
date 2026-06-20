import { beforeEach, describe, expect, it, vi } from "vitest";

const fakeDb = vi.hoisted(() => {
  const folders: Array<{
    id: string;
    organizationId: string;
    parentId: string | null;
    name: string;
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
      findMany: vi.fn(async ({ where }) => folders
        .filter((folder) => folder.organizationId === where.organizationId)
        .map((folder) => ({
          ...folder,
          _count: {
            documents: documents.filter((document) => document.folderId === folder.id).length,
            children: folders.filter((child) => child.parentId === folder.id).length,
          },
        }))),
    },
    document: {
      findMany: vi.fn(async ({ where }) => documents
        .filter((document) => document.organizationId === where.organizationId)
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
        return document;
      }),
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
      prisma.document.findMany.mockClear();
      prisma.document.findUnique.mockClear();
      prisma.document.update.mockClear();
    },
  };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

import {
  createDocumentFolder,
  listDocumentDirectory,
  moveDocumentToFolder,
} from "@/src/lib/documents/folders";

beforeEach(() => {
  fakeDb.reset();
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
  });

  it("moves a document only into folders from the same organization", async () => {
    fakeDb.folders.push({
      id: "folder_1",
      organizationId: "org_1",
      parentId: null,
      name: "Contracts",
      createdByUserId: "u1",
      createdAt: new Date("2026-06-20T00:00:00.000Z"),
      updatedAt: new Date("2026-06-20T00:00:00.000Z"),
    });
    fakeDb.documents.push({
      id: "doc_1",
      organizationId: "org_1",
      folderId: null,
      title: "Agreement",
      createdAt: new Date("2026-06-20T00:00:00.000Z"),
      updatedAt: new Date("2026-06-20T00:00:00.000Z"),
      branches: [],
      _count: { sections: 1 },
    });

    await expect(moveDocumentToFolder({
      documentId: "doc_1",
      folderId: "folder_1",
    })).resolves.toMatchObject({
      id: "doc_1",
      folderId: "folder_1",
    });
  });
});
