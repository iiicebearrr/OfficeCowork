import { mkdtemp, readFile, rm } from "node:fs/promises";
import { File as NodeFile } from "node:buffer";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  persistDocxUpload,
  validateDocxUploadFile,
} from "@/src/lib/import/uploads";

let tempRoot: string;

beforeEach(async () => {
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-uploads-"));
  vi.stubEnv("CONTENT_ROOT", path.join(tempRoot, "documents"));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(tempRoot, { recursive: true, force: true });
});

describe("docx upload persistence", () => {
  it("stores uploaded DOCX bytes under a safe upload root", async () => {
    const file = new NodeFile(["hello docx"], "Source File.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }) as unknown as File;

    const upload = await persistDocxUpload(file, { documentId: "doc_1" });

    expect(upload).toMatchObject({
      documentId: "doc_1",
      filename: "Source File.docx",
      size: file.size,
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    expect(upload.uploadPath).toContain(path.join(tempRoot, "uploads", "doc_1"));
    await expect(readFile(upload.uploadPath, "utf8")).resolves.toBe("hello docx");
  });

  it("rejects document ids that would escape the upload root", async () => {
    const file = new NodeFile(["hello docx"], "source.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }) as unknown as File;

    await expect(persistDocxUpload(file, { documentId: "../doc_1" })).rejects.toThrow(
      "Document id resolves outside upload root",
    );
  });
});

describe("validateDocxUploadFile", () => {
  it.each([
    [new NodeFile(["hello"], "source.txt", { type: "text/plain" }) as unknown as File, "file must be a .docx document"],
    [new NodeFile([""], "source.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }) as unknown as File, "file must not be empty"],
    [new NodeFile(["hello"], "source.docx", { type: "text/plain" }) as unknown as File, "file must be a DOCX document"],
  ])("rejects invalid uploads %#", (file, expectedError) => {
    expect(() => validateDocxUploadFile(file)).toThrow(expectedError);
  });

  it("rejects uploads over the configured maximum size", () => {
    const file = new NodeFile(["too large"], "source.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }) as unknown as File;
    const maxBytes = file.size - 1;

    expect(() => validateDocxUploadFile(file, { maxBytes })).toThrow(
      `file must be ${maxBytes} bytes or smaller`,
    );
  });
});
