import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  handleDocxImportJob,
  handlePreviewBuildJob,
} from "@/src/lib/jobs/dev-handlers";
import { previewSnapshotPath } from "@/src/lib/preview/snapshots";

const officeCliMock = vi.hoisted(() => ({
  readDocxOutline: vi.fn(),
}));

vi.mock("@/src/lib/import/officecli", () => ({
  readDocxOutline: officeCliMock.readDocxOutline,
}));

let tempRoot: string;

beforeEach(async () => {
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-jobs-"));
  vi.stubEnv("CONTENT_ROOT", path.join(tempRoot, "documents"));
  officeCliMock.readDocxOutline.mockReset();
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
        documentId: "doc_1",
        uploadPath: "/tmp/source.docx",
      },
    });

    expect(officeCliMock.readDocxOutline).toHaveBeenCalledWith("/tmp/source.docx");
    expect(result).toMatchObject({
      ok: true,
      type: "docx_import",
      documentId: "doc_1",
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
