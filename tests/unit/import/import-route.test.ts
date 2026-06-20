import { mkdtemp, readFile, rm } from "node:fs/promises";
import { File as NodeFile } from "node:buffer";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { enqueueJob } from "@/src/lib/jobs/queue";
import { POST } from "@/app/api/documents/[documentId]/import/route";

vi.mock("@/src/lib/auth/dev-session", () => ({
  getDevUserId: vi.fn(),
}));

vi.mock("@/src/lib/jobs/queue", () => ({
  enqueueJob: vi.fn(),
}));

const mockedGetDevUserId = vi.mocked(getDevUserId);
const mockedEnqueueJob = vi.mocked(enqueueJob);

let tempRoot: string;

beforeEach(async () => {
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-route-"));
  vi.stubEnv("CONTENT_ROOT", path.join(tempRoot, "documents"));
  mockedGetDevUserId.mockResolvedValue("dev-user");
  mockedEnqueueJob.mockResolvedValue({
    id: "job_1",
    documentId: null,
    type: "docx_import",
    payload: {},
    result: null,
    status: "queued",
    attempts: 0,
    createdByUserId: "dev-user",
    createdAt: new Date(),
    updatedAt: new Date(),
    startedAt: null,
    finishedAt: null,
    error: null,
  });
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  await rm(tempRoot, { recursive: true, force: true });
});

describe("POST /api/documents/[documentId]/import", () => {
  it("persists the uploaded DOCX and enqueues a job with an upload reference", async () => {
    const file = new NodeFile(["docx bytes"], "Plan.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }) as unknown as File;

    const response = await POST(requestWithFile(file), {
      params: Promise.resolve({ documentId: "doc_1" }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ jobId: "job_1" });
    expect(mockedEnqueueJob).toHaveBeenCalledWith({
      type: "docx_import",
      createdByUserId: "dev-user",
      payload: expect.objectContaining({
        documentId: "doc_1",
        filename: "Plan.docx",
        size: 10,
        contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        uploadPath: expect.stringContaining(path.join(tempRoot, "uploads", "doc_1")),
      }),
    });
    const payload = mockedEnqueueJob.mock.calls[0]?.[0].payload as { uploadPath: string };
    await expect(readFile(payload.uploadPath, "utf8")).resolves.toBe("docx bytes");
  });

  it("returns 400 when the upload is not a DOCX file", async () => {
    const file = new NodeFile(["hello"], "notes.txt", { type: "text/plain" }) as unknown as File;

    const response = await POST(requestWithFile(file), {
      params: Promise.resolve({ documentId: "doc_1" }),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "file must be a .docx document",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });
});

function requestWithFile(file: File) {
  return {
    formData: async () => ({
      get: (name: string) => (name === "file" ? file : null),
    }),
  } as Request;
}
