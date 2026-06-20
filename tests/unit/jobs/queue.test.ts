import { describe, expect, it, vi, beforeEach } from "vitest";
import { Prisma } from "@prisma/client";
import { failJob, succeedJob } from "@/src/lib/jobs/queue";

const prismaMock = vi.hoisted(() => ({
  job: {
    update: vi.fn(),
  },
}));

vi.mock("@/src/lib/prisma", () => ({
  prisma: prismaMock,
}));

beforeEach(() => {
  prismaMock.job.update.mockReset();
});

describe("job status persistence", () => {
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
});
