import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/snapshots/[documentId]/[branchId]/[revision]/preview.docx/route";
import {
  DOCX_CONTENT_TYPE,
  persistPreviewSnapshot,
  previewSnapshotPath,
} from "@/src/lib/preview/snapshots";

let tempRoot: string;

beforeEach(async () => {
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-snapshots-"));
  vi.stubEnv("CONTENT_ROOT", path.join(tempRoot, "documents"));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(tempRoot, { recursive: true, force: true });
});

describe("preview snapshot persistence", () => {
  it("stores preview.docx under an encoded snapshot path inside storage", async () => {
    const snapshot = await persistPreviewSnapshot({
      documentId: "doc 1",
      branchId: "feature/import & revise",
      revision: "rev/one",
      docx: Buffer.from("docx bytes"),
    });

    expect(snapshot.filePath).toBe(path.join(
      tempRoot,
      "snapshots",
      "doc%201",
      "feature%2Fimport%20%26%20revise",
      "rev%2Fone",
      "preview.docx",
    ));
    await expect(readFile(snapshot.filePath, "utf8")).resolves.toBe("docx bytes");
  });

  it("does not allow path traversal identifiers to escape snapshot storage", () => {
    const snapshotPath = previewSnapshotPath({
      documentId: "../outside",
      branchId: "..",
      revision: "rev/../../one",
    });

    expect(snapshotPath).toBe(path.join(
      tempRoot,
      "snapshots",
      "_..%2Foutside",
      "_..",
      "rev%2F..%2F..%2Fone",
      "preview.docx",
    ));
  });
});

describe("GET /api/snapshots/[documentId]/[branchId]/[revision]/preview.docx", () => {
  it("serves the persisted DOCX snapshot with the correct content type", async () => {
    await persistPreviewSnapshot({
      documentId: "doc 1",
      branchId: "feature/import",
      revision: "rev/one",
      docx: Buffer.from("docx bytes"),
    });

    const response = await GET(new Request(
      "http://localhost/api/snapshots/doc%201/feature%2Fimport/rev%2Fone/preview.docx",
    ), {
      params: Promise.resolve({
        documentId: "doc 1",
        branchId: "feature/import",
        revision: "rev/one",
      }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(DOCX_CONTENT_TYPE);
    expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="doc_1.docx"');
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(Buffer.from(await response.arrayBuffer()).toString("utf8")).toBe("docx bytes");
  });

  it("returns 404 when the snapshot has not been built", async () => {
    const response = await GET(new Request(
      "http://localhost/api/snapshots/doc_1/main/latest/preview.docx",
    ), {
      params: Promise.resolve({
        documentId: "doc_1",
        branchId: "main",
        revision: "latest",
      }),
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Preview snapshot not found" });
  });
});
