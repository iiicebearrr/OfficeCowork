import { describe, expect, it, vi, beforeEach } from "vitest";
import { Prisma } from "@prisma/client";
import { claimJobById, enqueueJob, failJob, listRecentJobs, succeedJob } from "@/src/lib/jobs/queue";

const prismaMock = vi.hoisted(() => ({
  job: {
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    findMany: vi.fn(),
  },
  auditEvent: {
    create: vi.fn(),
  },
}));

vi.mock("@/src/lib/prisma", () => ({
  prisma: prismaMock,
}));

beforeEach(() => {
  prismaMock.job.create.mockReset();
  prismaMock.job.update.mockReset();
  prismaMock.job.updateMany.mockReset();
  prismaMock.job.findUniqueOrThrow.mockReset();
  prismaMock.job.findMany.mockReset();
  prismaMock.auditEvent.create.mockReset();
});

describe("job status persistence", () => {
  it("enqueues a job and records an audit event", async () => {
    prismaMock.job.create.mockResolvedValueOnce({
      id: "job_1",
      type: "preview_build",
      status: "queued",
      documentId: "doc_1",
      createdByUserId: "user_1",
    });
    prismaMock.auditEvent.create.mockResolvedValueOnce({ id: "audit_1" });

    await expect(enqueueJob({
      type: "preview_build",
      payload: { branchId: "branch_1" },
      documentId: "doc_1",
      createdByUserId: "user_1",
    })).resolves.toMatchObject({
      id: "job_1",
    });

    expect(prismaMock.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        documentId: "doc_1",
        userId: "user_1",
        action: "job.enqueued",
        entityType: "job",
        entityId: "job_1",
      }),
    });
  });

  it("marks a job as succeeded with result payload and finished timestamp", async () => {
    prismaMock.job.update.mockResolvedValueOnce({
      id: "job_1",
      status: "succeeded",
      result: { snapshotPath: "/tmp/preview.docx" },
      error: null,
    });

    await succeedJob("job_1", { snapshotPath: "/tmp/preview.docx" });

    expect(prismaMock.job.update).toHaveBeenCalledWith({
      where: { id: "job_1" },
      data: {
        status: "succeeded",
        result: { snapshotPath: "/tmp/preview.docx" },
        error: null,
        finishedAt: expect.any(Date),
      },
    });
  });

  it("marks a job as failed with a normalized error and finished timestamp", async () => {
    prismaMock.job.update.mockResolvedValueOnce({
      id: "job_1",
      status: "failed",
      result: Prisma.JsonNull,
      error: "officecli is not installed",
    });

    await failJob("job_1", new Error("officecli is not installed"));

    expect(prismaMock.job.update).toHaveBeenCalledWith({
      where: { id: "job_1" },
      data: {
        status: "failed",
        result: Prisma.JsonNull,
        error: "officecli is not installed",
        finishedAt: expect.any(Date),
      },
    });
  });

  it("lists recent jobs with document titles", async () => {
    prismaMock.job.findMany.mockResolvedValueOnce([{
      id: "job_1",
      type: "preview_build",
      status: "queued",
      attempts: 0,
      payload: { documentId: "doc_1" },
      result: null,
      error: null,
      createdAt: new Date("2026-06-20T00:00:00.000Z"),
      updatedAt: new Date("2026-06-20T00:01:00.000Z"),
      startedAt: null,
      finishedAt: null,
      document: { title: "Contract" },
    }]);

    await expect(listRecentJobs()).resolves.toEqual([{
      id: "job_1",
      type: "preview_build",
      status: "queued",
      attempts: 0,
      payload: { documentId: "doc_1" },
      result: null,
      error: null,
      documentTitle: "Contract",
      createdAt: "2026-06-20T00:00:00.000Z",
      updatedAt: "2026-06-20T00:01:00.000Z",
      startedAt: null,
      finishedAt: null,
    }]);
  });

  it("claims a specific queued or failed job for manual execution", async () => {
    prismaMock.job.updateMany.mockResolvedValueOnce({ count: 1 });
    prismaMock.job.findUniqueOrThrow.mockResolvedValueOnce({
      id: "job_1",
      type: "docx_compare",
      status: "running",
      attempts: 2,
      payload: {},
    });

    await expect(claimJobById("job_1")).resolves.toMatchObject({
      id: "job_1",
      status: "running",
    });

    expect(prismaMock.job.updateMany).toHaveBeenCalledWith({
      where: {
        id: "job_1",
        status: { in: ["queued", "failed"] },
      },
      data: {
        status: "running",
        attempts: { increment: 1 },
        startedAt: expect.any(Date),
        finishedAt: null,
        error: null,
        result: Prisma.JsonNull,
      },
    });
  });
});
