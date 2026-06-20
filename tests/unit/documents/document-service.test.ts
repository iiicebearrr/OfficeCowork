import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import simpleGit from "simple-git";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createDocumentFromMarkdown,
  loadDocumentWorkbench,
} from "@/src/lib/documents/service";
import { splitMarkdownIntoSectionInputs } from "@/src/lib/documents/markdown-sections";

const fakeDb = vi.hoisted(() => {
  const documents: Array<{
    id: string;
    organizationId: string;
    title: string;
    repoPath: string;
    createdByUserId: string;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  const branches: Array<{
    id: string;
    documentId: string;
    name: string;
    ownerUserId: string;
    baseCommit: string;
    headCommit: string | null;
    status: "active" | "review" | "merged" | "conflict" | "closed";
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  const sections: Array<{
    id: string;
    documentId: string;
    sectionId: string;
    title: string;
    level: number;
    filename: string;
    titlePath: string[];
    orderIndex: number;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  const prisma = {
    $transaction: vi.fn(async (callback: (tx: typeof prisma) => unknown) => callback(prisma)),
    document: {
      create: vi.fn(async ({ data }) => {
        const now = new Date("2026-06-20T00:00:00.000Z");
        const document = {
          id: data.id,
          organizationId: data.organizationId,
          title: data.title,
          repoPath: data.repoPath,
          createdByUserId: data.createdByUserId,
          createdAt: now,
          updatedAt: now,
        };
        documents.push(document);
        return document;
      }),
      findUnique: vi.fn(async ({ where }) => {
        const document = documents.find((candidate) => candidate.id === where.id);
        if (!document) {
          return null;
        }

        return {
          ...document,
          branches: branches
            .filter((branch) => branch.documentId === document.id)
            .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime()),
          sections: sections
            .filter((section) => section.documentId === document.id)
            .sort((left, right) => left.orderIndex - right.orderIndex),
        };
      }),
    },
    branch: {
      createMany: vi.fn(async ({ data }) => {
        branches.push(...data.map((branch: typeof branches[number]) => ({
          ...branch,
          createdAt: new Date("2026-06-20T00:00:00.000Z"),
          updatedAt: new Date("2026-06-20T00:00:00.000Z"),
        })));
        return { count: data.length };
      }),
      create: vi.fn(async ({ data }) => {
        const branch = {
          ...data,
          createdAt: new Date("2026-06-20T00:00:00.000Z"),
          updatedAt: new Date("2026-06-20T00:00:00.000Z"),
        };
        branches.push(branch);
        return branch;
      }),
    },
    section: {
      createMany: vi.fn(async ({ data }) => {
        sections.push(...data.map((section: typeof sections[number]) => ({
          ...section,
          id: `${section.documentId}_${section.sectionId}`,
          createdAt: new Date("2026-06-20T00:00:00.000Z"),
          updatedAt: new Date("2026-06-20T00:00:00.000Z"),
        })));
        return { count: data.length };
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
    branches,
    sections,
    prisma,
    reset() {
      documents.length = 0;
      branches.length = 0;
      sections.length = 0;
      prisma.$transaction.mockClear();
      prisma.document.create.mockClear();
      prisma.document.findUnique.mockClear();
      prisma.branch.createMany.mockClear();
      prisma.branch.create.mockClear();
      prisma.section.createMany.mockClear();
      prisma.auditEvent.create.mockClear();
    },
  };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

let tempRoot: string;
let originalContentRoot: string | undefined;

beforeEach(async () => {
  fakeDb.reset();
  originalContentRoot = process.env.CONTENT_ROOT;
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-documents-"));
  process.env.CONTENT_ROOT = tempRoot;
});

afterEach(async () => {
  if (originalContentRoot === undefined) {
    delete process.env.CONTENT_ROOT;
  } else {
    process.env.CONTENT_ROOT = originalContentRoot;
  }

  await rm(tempRoot, { recursive: true, force: true });
});

describe("splitMarkdownIntoSectionInputs", () => {
  it("splits ATX headings into ordered document sections", () => {
    expect(splitMarkdownIntoSectionInputs({
      title: "Services Agreement",
      markdown: "# Intro\n\nHello\n\n## Scope\n\nWorld\n",
    })).toEqual([
      {
        id: "sec_1",
        title: "Intro",
        level: 1,
        markdown: "# Intro\n\nHello\n",
      },
      {
        id: "sec_2",
        title: "Scope",
        level: 2,
        markdown: "## Scope\n\nWorld\n",
      },
    ]);
  });

  it("creates a first editable section when markdown has no heading", () => {
    expect(splitMarkdownIntoSectionInputs({
      title: "Plain Notes",
      markdown: "First paragraph only.",
    })).toEqual([
      {
        id: "sec_1",
        title: "Plain Notes",
        level: 1,
        markdown: "# Plain Notes\n\nFirst paragraph only.\n",
      },
    ]);
  });
});

describe("document service", () => {
  it("creates a real document workspace and loads branch markdown for the workbench", async () => {
    const created = await createDocumentFromMarkdown({
      organizationId: "org_1",
      ownerUserId: "user_1",
      title: "Master Services Agreement",
      markdown: "# Intro\n\nHello\n\n## Scope\n\nWorld\n",
    });

    expect(created.document.id).not.toBe("demo");
    expect(created.editBranch.name).toBe("draft");
    expect(created.editBranch.id).not.toBe("draft");
    expect(fakeDb.documents).toHaveLength(1);
    expect(fakeDb.branches.map((branch) => branch.name).sort()).toEqual(["draft", "main"]);
    expect(fakeDb.sections.map((section) => section.sectionId)).toEqual(["sec_1", "sec_2"]);
    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "org_1",
        documentId: created.document.id,
        userId: "user_1",
        action: "document.created",
        entityType: "document",
        entityId: created.document.id,
      }),
    });

    const manifest = JSON.parse(
      await readFile(path.join(created.document.repoPath, "document.json"), "utf8"),
    ) as { title: string; sections: Array<{ id: string; filename: string }> };
    expect(manifest.title).toBe("Master Services Agreement");
    expect(manifest.sections.map((section) => section.id)).toEqual(["sec_1", "sec_2"]);
    await expect(readFile(path.join(
      created.document.repoPath,
      "sections",
      manifest.sections[0].filename,
    ), "utf8")).resolves.toContain("Hello");

    const branches = await simpleGit(created.document.repoPath).branchLocal();
    expect(branches.all).toEqual(expect.arrayContaining(["main", "draft"]));

    const loaded = await loadDocumentWorkbench(created.document.id);

    expect(loaded).toMatchObject({
      documentId: created.document.id,
      title: "Master Services Agreement",
      branch: {
        id: created.editBranch.id,
        name: "draft",
      },
      selectedSectionId: "sec_1",
    });
    expect(loaded?.sections).toHaveLength(2);
    expect(loaded?.sections[0]).toMatchObject({
      id: "sec_1",
      title: "Intro",
      markdown: expect.stringContaining("Hello"),
    });
  });

  it("creates a new editable branch from main when the draft branch was already merged", async () => {
    const created = await createDocumentFromMarkdown({
      organizationId: "org_1",
      ownerUserId: "user_1",
      title: "Merged Contract",
      markdown: "# Intro\n\nHello\n",
    });
    const draftBranch = fakeDb.branches.find((branch) => branch.name === "draft");
    expect(draftBranch).toBeDefined();
    if (draftBranch) {
      draftBranch.status = "merged";
    }

    const loaded = await loadDocumentWorkbench(created.document.id);

    expect(loaded?.branch.name).toMatch(/^draft-/);
    expect(loaded?.branch.status).toBe("active");
    expect(fakeDb.prisma.branch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        documentId: created.document.id,
        ownerUserId: "user_1",
        status: "active",
      }),
    });
    const branches = await simpleGit(created.document.repoPath).branchLocal();
    expect(branches.all).toContain(loaded?.branch.name);
  });
});
