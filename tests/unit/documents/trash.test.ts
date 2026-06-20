import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fakeDb = vi.hoisted(() => {
  const documents: Array<{
    id: string;
    organizationId: string;
    title: string;
    repoPath: string;
    folderId: string | null;
    deletedAt: Date | null;
    trashExpiresAt: Date | null;
    deletedByUserId: string | null;
  }> = [];

  const prisma = {
    document: {
      findUnique: vi.fn(async ({ where }) => (
        documents.find((document) => document.id === where.id) ?? null
      )),
      update: vi.fn(async ({ where, data }) => {
        const document = documents.find((candidate) => candidate.id === where.id);
        if (!document) {
          throw new Error("document not found");
        }
        Object.assign(document, data);
        return document;
      }),
      findMany: vi.fn(async ({ where }) => documents.filter((document) => (
        document.deletedAt !== null
        && document.trashExpiresAt !== null
        && document.trashExpiresAt <= where.trashExpiresAt.lte
      ))),
      deleteMany: vi.fn(async ({ where }) => {
        const ids = new Set(where.id.in);
        const before = documents.length;
        for (let index = documents.length - 1; index >= 0; index -= 1) {
          if (ids.has(documents[index].id)) {
            documents.splice(index, 1);
          }
        }
        return { count: before - documents.length };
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
    documents,
    prisma,
    reset() {
      documents.length = 0;
      prisma.document.findUnique.mockClear();
      prisma.document.update.mockClear();
      prisma.document.findMany.mockClear();
      prisma.document.deleteMany.mockClear();
      prisma.auditEvent.create.mockClear();
    },
  };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

import {
  purgeExpiredTrashedDocuments,
  trashDocument,
} from "@/src/lib/documents/trash";

let tempRoot: string;

beforeEach(async () => {
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-trash-"));
});

beforeEach(() => {
  fakeDb.reset();
});

afterEach(async () => {
  await rm(tempRoot, { force: true, recursive: true });
});

describe("document trash service", () => {
  it("moves a document to trash for seven days instead of deleting it", async () => {
    fakeDb.documents.push({
      id: "doc_1",
      organizationId: "org_1",
      title: "Master Agreement",
      repoPath: "/repo/doc_1",
      folderId: "folder_1",
      deletedAt: null,
      trashExpiresAt: null,
      deletedByUserId: null,
    });

    const result = await trashDocument({
      documentId: "doc_1",
      actorUserId: "user_1",
      now: new Date("2026-06-20T10:00:00.000Z"),
    });

    expect(result).toMatchObject({
      id: "doc_1",
      folderId: null,
      deletedAt: new Date("2026-06-20T10:00:00.000Z"),
      trashExpiresAt: new Date("2026-06-27T10:00:00.000Z"),
      deletedByUserId: "user_1",
    });
    expect(fakeDb.prisma.document.deleteMany).not.toHaveBeenCalled();
    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "org_1",
        documentId: "doc_1",
        userId: "user_1",
        action: "document.trashed",
        entityType: "document",
        entityId: "doc_1",
      }),
    });
  });

  it("hard deletes only trash entries whose seven-day retention has expired", async () => {
    const expiredRepoPath = path.join(tempRoot, "doc_expired");
    const retainedRepoPath = path.join(tempRoot, "doc_retained");
    await mkdir(expiredRepoPath);
    await mkdir(retainedRepoPath);

    fakeDb.documents.push(
      {
        id: "doc_expired",
        organizationId: "org_1",
        title: "Expired",
        repoPath: expiredRepoPath,
        folderId: null,
        deletedAt: new Date("2026-06-20T00:00:00.000Z"),
        trashExpiresAt: new Date("2026-06-27T00:00:00.000Z"),
        deletedByUserId: "user_1",
      },
      {
        id: "doc_retained",
        organizationId: "org_1",
        title: "Retained",
        repoPath: retainedRepoPath,
        folderId: null,
        deletedAt: new Date("2026-06-25T00:00:00.000Z"),
        trashExpiresAt: new Date("2026-07-02T00:00:00.000Z"),
        deletedByUserId: "user_1",
      },
    );

    await expect(purgeExpiredTrashedDocuments({
      now: new Date("2026-06-28T00:00:00.000Z"),
    })).resolves.toEqual({
      count: 1,
      documentIds: ["doc_expired"],
    });
    expect(fakeDb.documents.map((document) => document.id)).toEqual(["doc_retained"]);
    await expect(stat(expiredRepoPath)).rejects.toThrow();
    await expect(stat(retainedRepoPath)).resolves.toBeDefined();
  });
});
