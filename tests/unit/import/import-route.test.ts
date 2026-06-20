import { mkdtemp, readFile, rm } from "node:fs/promises";
import { File as NodeFile } from "node:buffer";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { enqueueJob } from "@/src/lib/jobs/queue";
import { POST } from "@/app/api/documents/[documentId]/import/route";
import {
  PermissionDeniedError,
  requirePermission,
} from "@/src/lib/permissions/service";

const fakeDb = vi.hoisted(() => {
  const prisma = {
    branch: {
      findFirst: vi.fn(async () => ({
        id: "branch_1",
        documentId: "doc_1",
        name: "draft",
        status: "active",
      })),
    },
    importSession: {
      create: vi.fn(async ({ data }) => ({
        id: "import_1",
        ...data,
      })),
    },
  };

  return {
    prisma,
    reset() {
      prisma.branch.findFirst.mockClear();
      prisma.importSession.create.mockClear();
    },
  };
});

vi.mock("@/src/lib/auth/dev-session", () => ({
  getDevUserId: vi.fn(),
}));

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

vi.mock("@/src/lib/jobs/queue", () => ({
  enqueueJob: vi.fn(),
}));

vi.mock("@/src/lib/permissions/service", () => ({
  PermissionDeniedError: class PermissionDeniedError extends Error {
    readonly status = 403;

    constructor(message = "Permission denied") {
      super(message);
      this.name = "PermissionDeniedError";
    }
  },
  requirePermission: vi.fn(async () => ({ allowed: true, reason: "dev_fallback_no_grants" })),
}));

const mockedGetDevUserId = vi.mocked(getDevUserId);
const mockedEnqueueJob = vi.mocked(enqueueJob);
const mockedRequirePermission = vi.mocked(requirePermission);

let tempRoot: string;

function deniedPermission() {
  return new PermissionDeniedError("Permission denied", {
    allowed: false,
    reason: "no_matching_grant",
  });
}

beforeEach(async () => {
  fakeDb.reset();
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-route-"));
  vi.stubEnv("CONTENT_ROOT", path.join(tempRoot, "documents"));
  mockedGetDevUserId.mockResolvedValue("dev-user");
  mockedRequirePermission.mockReset();
  mockedRequirePermission.mockResolvedValue({ allowed: true, reason: "dev_fallback_no_grants" });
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
    await expect(response.json()).resolves.toEqual({
      importId: "import_1",
      jobId: "job_1",
    });
    expect(fakeDb.prisma.importSession.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        documentId: "doc_1",
        branchId: "branch_1",
        uploadedByUserId: "dev-user",
        sourceFilename: "Plan.docx",
        snapshotPath: expect.stringContaining(path.join(tempRoot, "uploads", "doc_1")),
        status: "uploaded",
      }),
    });
    expect(mockedEnqueueJob).toHaveBeenCalledWith({
      type: "docx_import",
      documentId: "doc_1",
      createdByUserId: "dev-user",
      payload: expect.objectContaining({
        importId: "import_1",
        documentId: "doc_1",
        branchId: "branch_1",
        filename: "Plan.docx",
        size: 10,
        contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        uploadPath: expect.stringContaining(path.join(tempRoot, "uploads", "doc_1")),
      }),
    });
    const payload = mockedEnqueueJob.mock.calls[0]?.[0].payload as { uploadPath: string };
    await expect(readFile(payload.uploadPath, "utf8")).resolves.toBe("docx bytes");
    expect(mockedRequirePermission).toHaveBeenCalledWith({
      userId: "dev-user",
      action: "edit",
      target: {
        documentId: "doc_1",
        branchId: "branch_1",
      },
      allowDevFallbackWhenNoGrants: true,
    });
  });

  it("returns 403 and does not persist the upload when branch edit permission is denied", async () => {
    const file = new NodeFile(["docx bytes"], "Plan.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }) as unknown as File;
    mockedRequirePermission.mockRejectedValueOnce(deniedPermission());

    const response = await POST(requestWithFile(file), {
      params: Promise.resolve({ documentId: "doc_1" }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "permission_denied",
    });
    expect(fakeDb.prisma.importSession.create).not.toHaveBeenCalled();
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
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

  it("returns 400 when branchId is missing", async () => {
    const file = new NodeFile(["docx bytes"], "Plan.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }) as unknown as File;

    const response = await POST(requestWithFile(file, { branchId: null }), {
      params: Promise.resolve({ documentId: "doc_1" }),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "branchId is required",
    });
    expect(fakeDb.prisma.importSession.create).not.toHaveBeenCalled();
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });
});

function requestWithFile(file: File, options: { branchId?: string | null } = {}) {
  const branchId = options.branchId === undefined ? "branch_1" : options.branchId;

  return {
    formData: async () => ({
      get: (name: string) => {
        if (name === "file") {
          return file;
        }
        if (name === "branchId") {
          return branchId;
        }
        return null;
      },
    }),
  } as Request;
}
