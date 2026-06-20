import { beforeEach, describe, expect, it, vi } from "vitest";

const fakeDb = vi.hoisted(() => {
  const prisma = {
    document: {
      findUnique: vi.fn(async ({ where }) => (
        where.id === "doc_1"
          ? { id: "doc_1", organizationId: "org_1", repoPath: "/tmp/doc_1" }
          : null
      )),
    },
    versionTag: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }) => ({
        id: "tag_1",
        ...data,
        createdAt: new Date("2026-06-20T00:00:00.000Z"),
      })),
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
    prisma,
    reset() {
      prisma.document.findUnique.mockClear();
      prisma.versionTag.findFirst.mockClear();
      prisma.versionTag.create.mockClear();
      prisma.auditEvent.create.mockClear();
    },
  };
});

const repoMock = vi.hoisted(() => ({
  checkout: vi.fn(),
  headCommit: vi.fn(async () => "abc123"),
  tag: vi.fn(),
}));

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

vi.mock("@/src/lib/git/document-repo", () => ({
  DocumentRepo: vi.fn(() => repoMock),
}));

import { createVersionTag } from "@/src/lib/review/version-tags";

beforeEach(() => {
  fakeDb.reset();
  repoMock.checkout.mockClear();
  repoMock.headCommit.mockClear();
  repoMock.tag.mockClear();
});

describe("version tags", () => {
  it("creates a Git tag record and writes an audit event", async () => {
    await expect(createVersionTag({
      documentId: "doc_1",
      tagName: "v1.0.0",
      createdByUserId: "reviewer_1",
      releaseNotes: "Approved baseline",
    })).resolves.toMatchObject({
      id: "tag_1",
      documentId: "doc_1",
      tagName: "v1.0.0",
      commitHash: "abc123",
    });

    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "org_1",
        documentId: "doc_1",
        userId: "reviewer_1",
        action: "version_tag.created",
        entityType: "version_tag",
        entityId: "tag_1",
      }),
    });
  });
});
