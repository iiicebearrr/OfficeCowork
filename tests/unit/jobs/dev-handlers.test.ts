import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  handleGitCheckpointJob,
  handleDocxCompareJob,
  handleDocxImportJob,
  handlePreviewBuildJob,
} from "@/src/lib/jobs/dev-handlers";
import { DocumentRepo } from "@/src/lib/git/document-repo";
import { previewSnapshotPath } from "@/src/lib/preview/snapshots";

const fakeDb = vi.hoisted(() => ({
  prisma: {
    branch: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  },
}));
const officeCliMock = vi.hoisted(() => ({
  readDocxOutline: vi.fn(),
}));
const importSessionMock = vi.hoisted(() => ({
  buildAndPersistImportComparison: vi.fn(),
  applyAcceptedImportSections: vi.fn(),
}));

vi.mock("@/src/lib/import/officecli", () => ({
  readDocxOutline: officeCliMock.readDocxOutline,
}));

vi.mock("@/src/lib/import/import-sessions", () => ({
  buildAndPersistImportComparison: importSessionMock.buildAndPersistImportComparison,
  applyAcceptedImportSections: importSessionMock.applyAcceptedImportSections,
}));

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

let tempRoot: string;

beforeEach(async () => {
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-jobs-"));
  vi.stubEnv("CONTENT_ROOT", path.join(tempRoot, "documents"));
  fakeDb.prisma.branch.findFirst.mockReset();
  fakeDb.prisma.branch.update.mockReset();
  officeCliMock.readDocxOutline.mockReset();
  importSessionMock.buildAndPersistImportComparison.mockReset();
  importSessionMock.buildAndPersistImportComparison.mockResolvedValue({
    schemaVersion: 1,
    importId: "import_1",
    sections: [],
  });
  importSessionMock.applyAcceptedImportSections.mockReset();
  importSessionMock.applyAcceptedImportSections.mockResolvedValue({
    importId: "import_1",
    documentId: "doc_1",
    branchId: "branch_1",
    appliedSectionCount: 2,
    commit: "abc123",
  });
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(tempRoot, { recursive: true, force: true });
});

describe("development job handlers", () => {
  it("builds and persists a real DOCX preview from deterministic payload content", async () => {
    const result = await handlePreviewBuildJob({
      id: "job_preview_1",
      type: "preview_build",
      attempts: 1,
      payload: {
        documentId: "doc_1",
        branchId: "feature/import",
        revision: "rev/one",
        title: "Policy",
        markdown: "# Policy\n\nPreview body",
      },
    });

    const snapshotPath = previewSnapshotPath({
      documentId: "doc_1",
      branchId: "feature/import",
      revision: "rev/one",
    });
    const bytes = await readFile(snapshotPath);

    expect(result).toMatchObject({
      ok: true,
      type: "preview_build",
      documentId: "doc_1",
      branchId: "feature/import",
      revision: "rev/one",
      snapshotPath,
      source: "payload",
    });
    expect(bytes.subarray(0, 2).toString("utf8")).toBe("PK");
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it("creates a real Git checkpoint on the target branch and updates branch head", async () => {
    const repoPath = path.join(tempRoot, "documents", "doc_1");
    const repo = new DocumentRepo(repoPath);
    await repo.init();
    await repo.writeFile("document.json", "{}");
    await repo.writeFile("sections/0001-intro.md", "# Intro\n");
    await repo.commit("Initial document");
    await repo.createBranch("draft");
    await repo.writeFile("sections/0001-intro.md", "# Updated checkpoint\n");
    await repo.checkout("main");
    fakeDb.prisma.branch.findFirst.mockResolvedValueOnce({
      id: "branch_1",
      name: "draft",
      status: "active",
    });
    fakeDb.prisma.branch.update.mockImplementation(async ({ data }) => data);

    const result = await handleGitCheckpointJob({
      id: "job_checkpoint_1",
      type: "git_checkpoint",
      attempts: 1,
      payload: {
        documentId: "doc_1",
        branchId: "branch_1",
        message: "Manual checkpoint",
      },
    });

    expect(result).toMatchObject({
      ok: true,
      type: "git_checkpoint",
      handledBy: "dev-worker",
      documentId: "doc_1",
      branchId: "branch_1",
      branchName: "draft",
      checkpointCommit: expect.stringMatching(/^[0-9a-f]{40}$/),
    });
    expect(fakeDb.prisma.branch.update).toHaveBeenCalledWith({
      where: { id: "branch_1" },
      data: { headCommit: (result as { checkpointCommit: string }).checkpointCommit },
    });
    await expect(repo.headCommit()).resolves.toBe((result as { checkpointCommit: string }).checkpointCommit);
  });

  it("requires docx import payloads to include uploadPath and documentId", async () => {
    await expect(handleDocxImportJob({
      id: "job_import_1",
      type: "docx_import",
      attempts: 1,
      payload: { uploadPath: "/tmp/source.docx" },
    })).rejects.toThrow("docx_import payload requires documentId and uploadPath");
  });

  it("imports a DOCX outline through officecli and splits it into sections", async () => {
    officeCliMock.readDocxOutline.mockResolvedValueOnce([
      { type: "heading", level: 1, text: "Intro" },
      { type: "paragraph", text: "Welcome" },
    ]);

    const result = await handleDocxImportJob({
      id: "job_import_1",
      type: "docx_import",
      attempts: 1,
      payload: {
        importId: "import_1",
        documentId: "doc_1",
        uploadPath: "/tmp/source.docx",
      },
    });

    expect(officeCliMock.readDocxOutline).toHaveBeenCalledWith("/tmp/source.docx");
    expect(importSessionMock.buildAndPersistImportComparison).toHaveBeenCalledWith({
      importId: "import_1",
      sections: [
        {
          id: "sec_1",
          title: "Intro",
          level: 1,
          markdown: "# Intro\n\nWelcome\n\n",
        },
      ],
    });
    expect(result).toMatchObject({
      ok: true,
      type: "docx_import",
      documentId: "doc_1",
      importId: "import_1",
      uploadPath: "/tmp/source.docx",
      sectionCount: 1,
      sections: [
        {
          id: "sec_1",
          title: "Intro",
          level: 1,
          markdown: "# Intro\n\nWelcome\n\n",
        },
      ],
    });
  });

  it("applies accepted DOCX comparison sections through the import service", async () => {
    const result = await handleDocxCompareJob({
      id: "job_compare_1",
      type: "docx_compare",
      attempts: 1,
      payload: {
        importId: "import_1",
        acceptedSectionIds: ["sec_1", "sec_2"],
      },
    });

    expect(importSessionMock.applyAcceptedImportSections).toHaveBeenCalledWith({
      importId: "import_1",
      acceptedSectionIds: ["sec_1", "sec_2"],
    });
    expect(result).toMatchObject({
      ok: true,
      type: "docx_compare",
      handledBy: "dev-worker",
      importId: "import_1",
      acceptedSectionCount: 2,
      commit: "abc123",
    });
  });

  it("surfaces officecli install guidance instead of treating imports as successful", async () => {
    officeCliMock.readDocxOutline.mockRejectedValueOnce(
      new Error("officecli is not installed. Install with curl -fsSL https://d.officecli.ai/install.sh | bash"),
    );

    await expect(handleDocxImportJob({
      id: "job_import_1",
      type: "docx_import",
      attempts: 1,
      payload: {
        documentId: "doc_1",
        uploadPath: "/tmp/source.docx",
      },
    })).rejects.toThrow("officecli is not installed. Install with");
  });
});
