import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import simpleGit from "simple-git";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialManifest } from "@/src/lib/content/manifest";
import { DocumentRepo } from "@/src/lib/git/document-repo";
import {
  applyAcceptedImportSections,
  buildAndPersistImportComparison,
  type ImportComparison,
} from "@/src/lib/import/import-sessions";

const fakeDb = vi.hoisted(() => {
  let session: {
    id: string;
    documentId: string;
    branchId: string;
    sourceFilename: string;
    status: string;
    comparison: unknown;
    document: { id: string; repoPath: string };
    branch: { id: string; name: string };
  };

  const prisma = {
    $transaction: vi.fn(async (callback: (tx: typeof prisma) => unknown) => callback(prisma)),
    importSession: {
      findUnique: vi.fn(async () => session),
      update: vi.fn(async ({ data }) => {
        session = {
          ...session,
          ...data,
          comparison: data.comparison ?? session.comparison,
        };
        return session;
      }),
    },
    branch: {
      update: vi.fn(),
    },
    section: {
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
  };

  return {
    prisma,
    get session() {
      return session;
    },
    setSession(nextSession: typeof session) {
      session = nextSession;
    },
    reset() {
      prisma.$transaction.mockClear();
      prisma.importSession.findUnique.mockClear();
      prisma.importSession.update.mockClear();
      prisma.branch.update.mockReset();
      prisma.section.deleteMany.mockClear();
      prisma.section.createMany.mockClear();
    },
  };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

let tempRoot: string;

beforeEach(async () => {
  fakeDb.reset();
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-import-session-"));
});

afterEach(async () => {
  await rm(tempRoot, { recursive: true, force: true });
});

describe("import session service", () => {
  it("builds and persists a section comparison against the target branch", async () => {
    const repoPath = await createRepo({
      documentId: "doc_1",
      title: "Agreement",
      sections: [
        { id: "sec_1", title: "Intro", level: 1, markdown: "# Intro\n\nCurrent intro.\n" },
      ],
    });
    fakeDb.setSession(importSession({
      repoPath,
      comparison: null,
    }));

    const comparison = await buildAndPersistImportComparison({
      importId: "import_1",
      sections: [
        { id: "sec_1", title: "Intro", level: 1, markdown: "# Intro\n\nImported intro.\n" },
        { id: "sec_2", title: "New Terms", level: 1, markdown: "# New Terms\n\nImported terms.\n" },
      ],
    });

    expect(comparison.sections).toEqual([
      expect.objectContaining({
        id: "sec_1",
        currentSectionId: "sec_1",
        importedSectionId: "sec_1",
        status: "modified",
        matchReason: "id",
        currentMarkdown: "# Intro\n\nCurrent intro.\n",
        importedMarkdown: "# Intro\n\nImported intro.\n",
      }),
      expect.objectContaining({
        id: "sec_2",
        currentSectionId: null,
        importedSectionId: "sec_2",
        status: "added",
        matchReason: "unmatched",
        importedMarkdown: "# New Terms\n\nImported terms.\n",
      }),
    ]);
    expect(fakeDb.prisma.importSession.update).toHaveBeenCalledWith({
      where: { id: "import_1" },
      data: {
        status: "compared",
        comparison: expect.objectContaining({
          schemaVersion: 1,
          importId: "import_1",
          branchId: "branch_1",
          sections: comparison.sections,
        }),
      },
    });
  });

  it("applies accepted modified and added sections to the import branch", async () => {
    const repoPath = await createRepo({
      documentId: "doc_1",
      title: "Agreement",
      sections: [
        { id: "sec_1", title: "Intro", level: 1, markdown: "# Intro\n\nCurrent intro.\n" },
      ],
    });
    const comparison: ImportComparison = {
      schemaVersion: 1,
      importId: "import_1",
      documentId: "doc_1",
      branchId: "branch_1",
      sourceFilename: "Agreement.docx",
      comparedAt: "2026-06-20T00:00:00.000Z",
      sections: [
        {
          id: "sec_1",
          title: "Intro",
          level: 1,
          titlePath: ["Intro"],
          status: "modified",
          matchReason: "id",
          currentSectionId: "sec_1",
          importedSectionId: "sec_1",
          currentMarkdown: "# Intro\n\nCurrent intro.\n",
          importedMarkdown: "# Intro\n\nImported intro.\n",
        },
        {
          id: "sec_2",
          title: "New Terms",
          level: 1,
          titlePath: ["New Terms"],
          status: "added",
          matchReason: "unmatched",
          currentSectionId: null,
          importedSectionId: "sec_2",
          importedMarkdown: "# New Terms\n\nImported terms.\n",
        },
      ],
    };
    fakeDb.setSession(importSession({
      repoPath,
      comparison,
      status: "accepting",
    }));
    fakeDb.prisma.branch.update.mockImplementation(async ({ data }) => data);

    const result = await applyAcceptedImportSections({
      importId: "import_1",
      acceptedSectionIds: ["sec_1", "sec_2"],
    });

    const git = simpleGit(repoPath);
    const manifest = JSON.parse(await git.raw(["show", "draft:document.json"])) as {
      sections: Array<{ id: string; title: string; filename: string }>;
    };
    expect(manifest.sections.map((section) => section.id)).toEqual(["sec_1", "sec_2"]);
    expect(manifest.sections.map((section) => section.title)).toEqual(["Intro", "New Terms"]);
    await expect(git.raw(["show", `draft:sections/${manifest.sections[0].filename}`]))
      .resolves.toBe("# Intro\n\nImported intro.\n");
    await expect(git.raw(["show", `draft:sections/${manifest.sections[1].filename}`]))
      .resolves.toBe("# New Terms\n\nImported terms.\n");
    expect(result).toMatchObject({
      importId: "import_1",
      documentId: "doc_1",
      branchId: "branch_1",
      appliedSectionCount: 2,
    });
    expect(result.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(fakeDb.prisma.branch.update).toHaveBeenCalledWith({
      where: { id: "branch_1" },
      data: { headCommit: result.commit },
    });
    expect(fakeDb.prisma.importSession.update).toHaveBeenCalledWith({
      where: { id: "import_1" },
      data: {
        status: "accepted",
        comparison: expect.objectContaining({
          acceptedSectionIds: ["sec_1", "sec_2"],
          appliedCommit: result.commit,
        }),
      },
    });
  });

  it("rewrites section files when accepted deletions change manifest filenames", async () => {
    const repoPath = await createRepo({
      documentId: "doc_1",
      title: "Agreement",
      sections: [
        { id: "sec_1", title: "Intro", level: 1, markdown: "# Intro\n\nDelete me.\n" },
        { id: "sec_2", title: "Scope", level: 1, markdown: "# Scope\n\nKeep me.\n" },
      ],
    });
    const comparison: ImportComparison = {
      schemaVersion: 1,
      importId: "import_1",
      documentId: "doc_1",
      branchId: "branch_1",
      sourceFilename: "Agreement.docx",
      comparedAt: "2026-06-20T00:00:00.000Z",
      sections: [
        {
          id: "deleted:sec_1",
          title: "Intro",
          level: 1,
          titlePath: ["Intro"],
          status: "deleted",
          matchReason: "deleted",
          currentSectionId: "sec_1",
          importedSectionId: null,
          currentMarkdown: "# Intro\n\nDelete me.\n",
        },
      ],
    };
    fakeDb.setSession(importSession({
      repoPath,
      comparison,
      status: "accepting",
    }));
    fakeDb.prisma.branch.update.mockImplementation(async ({ data }) => data);

    await applyAcceptedImportSections({
      importId: "import_1",
      acceptedSectionIds: ["deleted:sec_1"],
    });

    const git = simpleGit(repoPath);
    const manifest = JSON.parse(await git.raw(["show", "draft:document.json"])) as {
      sections: Array<{ id: string; title: string; filename: string }>;
    };
    expect(manifest.sections).toEqual([
      expect.objectContaining({
        id: "sec_2",
        title: "Scope",
        filename: "0001-scope.md",
      }),
    ]);
    await expect(git.raw(["show", "draft:sections/0001-scope.md"]))
      .resolves.toBe("# Scope\n\nKeep me.\n");
    await expect(git.raw(["show", "draft:sections/0002-scope.md"]))
      .rejects.toThrow();
  });

  it("rejects applying an import that is no longer accepting changes", async () => {
    const repoPath = await createRepo({
      documentId: "doc_1",
      title: "Agreement",
      sections: [
        { id: "sec_1", title: "Intro", level: 1, markdown: "# Intro\n\nCurrent intro.\n" },
      ],
    });
    fakeDb.setSession(importSession({
      repoPath,
      status: "accepted",
      comparison: {
        schemaVersion: 1,
        importId: "import_1",
        documentId: "doc_1",
        branchId: "branch_1",
        sourceFilename: "Agreement.docx",
        comparedAt: "2026-06-20T00:00:00.000Z",
        sections: [
          {
            id: "sec_2",
            title: "New Terms",
            level: 1,
            titlePath: ["New Terms"],
            status: "added",
            matchReason: "unmatched",
            currentSectionId: null,
            importedSectionId: "sec_2",
            importedMarkdown: "# New Terms\n\nImported terms.\n",
          },
        ],
      },
    }));

    await expect(applyAcceptedImportSections({
      importId: "import_1",
      acceptedSectionIds: ["sec_2"],
    })).rejects.toThrow("Import session is not accepting changes");
  });

  it("preserves imported order and updates matched section heading metadata", async () => {
    const repoPath = await createRepo({
      documentId: "doc_1",
      title: "Agreement",
      sections: [
        { id: "sec_1", title: "Intro", level: 1, markdown: "# Intro\n\nCurrent intro.\n" },
        { id: "sec_3", title: "Scope", level: 1, markdown: "# Scope\n\nCurrent scope.\n" },
      ],
    });
    const comparison: ImportComparison = {
      schemaVersion: 1,
      importId: "import_1",
      documentId: "doc_1",
      branchId: "branch_1",
      sourceFilename: "Agreement.docx",
      comparedAt: "2026-06-20T00:00:00.000Z",
      sections: [
        {
          id: "sec_1",
          title: "Introduction",
          level: 1,
          titlePath: ["Introduction"],
          status: "modified",
          matchReason: "id",
          currentSectionId: "sec_1",
          importedSectionId: "sec_1",
          currentMarkdown: "# Intro\n\nCurrent intro.\n",
          importedMarkdown: "# Introduction\n\nImported intro.\n",
        },
        {
          id: "sec_2",
          title: "Commercial Terms",
          level: 2,
          titlePath: ["Introduction", "Commercial Terms"],
          status: "added",
          matchReason: "unmatched",
          currentSectionId: null,
          importedSectionId: "sec_2",
          importedMarkdown: "## Commercial Terms\n\nInserted in the middle.\n",
        },
        {
          id: "sec_3",
          title: "Scope",
          level: 1,
          titlePath: ["Scope"],
          status: "unchanged",
          matchReason: "id",
          currentSectionId: "sec_3",
          importedSectionId: "sec_3",
          currentMarkdown: "# Scope\n\nCurrent scope.\n",
          importedMarkdown: "# Scope\n\nCurrent scope.\n",
        },
      ],
    };
    fakeDb.setSession(importSession({
      repoPath,
      comparison,
      status: "accepting",
    }));
    fakeDb.prisma.branch.update.mockImplementation(async ({ data }) => data);

    await applyAcceptedImportSections({
      importId: "import_1",
      acceptedSectionIds: ["sec_1", "sec_2"],
    });

    const git = simpleGit(repoPath);
    const manifest = JSON.parse(await git.raw(["show", "draft:document.json"])) as {
      sections: Array<{ id: string; title: string; level: number; filename: string; titlePath: string[] }>;
    };
    expect(manifest.sections.map((section) => section.id)).toEqual(["sec_1", "sec_2", "sec_3"]);
    expect(manifest.sections.map((section) => section.title)).toEqual(["Introduction", "Commercial Terms", "Scope"]);
    expect(manifest.sections.map((section) => section.level)).toEqual([1, 2, 1]);
    expect(manifest.sections[1].titlePath).toEqual(["Introduction", "Commercial Terms"]);
    await expect(git.raw(["show", `draft:sections/${manifest.sections[0].filename}`]))
      .resolves.toBe("# Introduction\n\nImported intro.\n");
    await expect(git.raw(["show", `draft:sections/${manifest.sections[1].filename}`]))
      .resolves.toBe("## Commercial Terms\n\nInserted in the middle.\n");
    await expect(git.raw(["show", `draft:sections/${manifest.sections[2].filename}`]))
      .resolves.toBe("# Scope\n\nCurrent scope.\n");
  });
});

async function createRepo(input: {
  documentId: string;
  title: string;
  sections: Array<{
    id: string;
    title: string;
    level: number;
    markdown: string;
  }>;
}) {
  const repoPath = path.join(tempRoot, input.documentId);
  const repo = new DocumentRepo(repoPath);
  const manifest = createInitialManifest(input);

  await repo.init();
  await repo.writeFile("document.json", JSON.stringify(manifest, null, 2));
  await Promise.all(manifest.sections.map((section) => {
    const source = input.sections.find((candidate) => candidate.id === section.id);
    return repo.writeFile(path.join("sections", section.filename), source?.markdown ?? "");
  }));
  await repo.commit("Initial document");
  await repo.createBranch("draft");
  await repo.checkout("main");

  return repoPath;
}

function importSession(input: {
  repoPath: string;
  comparison: unknown;
  status?: string;
}) {
  return {
    id: "import_1",
    documentId: "doc_1",
    branchId: "branch_1",
    sourceFilename: "Agreement.docx",
    status: input.status ?? "uploaded",
    comparison: input.comparison,
    document: {
      id: "doc_1",
      repoPath: input.repoPath,
    },
    branch: {
      id: "branch_1",
      name: "draft",
    },
  };
}
