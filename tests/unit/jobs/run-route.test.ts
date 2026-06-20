import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/jobs/[jobId]/run/route";
import { JobRunError, runJobById } from "@/src/lib/jobs/manual-runner";

vi.mock("@/src/lib/jobs/manual-runner", () => ({
  JobRunError: class JobRunError extends Error {
    constructor(message: string, readonly status: number) {
      super(message);
      this.name = "JobRunError";
    }
  },
  runJobById: vi.fn(),
}));

const mockedRunJobById = vi.mocked(runJobById);

describe("POST /api/jobs/[jobId]/run", () => {
  beforeEach(() => {
    mockedRunJobById.mockReset();
  });

  it("runs a queued job by id", async () => {
    mockedRunJobById.mockResolvedValueOnce({
      status: "succeeded",
      result: { ok: true },
    });

    const response = await POST(new Request("http://localhost/api/jobs/job_1/run", {
      method: "POST",
    }), {
      params: Promise.resolve({ jobId: "job_1" }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      run: {
        status: "succeeded",
        result: { ok: true },
      },
    });
    expect(mockedRunJobById).toHaveBeenCalledWith("job_1");
  });

  it("returns a structured error when the job cannot be claimed", async () => {
    mockedRunJobById.mockRejectedValueOnce(new JobRunError("Job is not queued or failed", 409));

    const response = await POST(new Request("http://localhost/api/jobs/job_1/run", {
      method: "POST",
    }), {
      params: Promise.resolve({ jobId: "job_1" }),
    });

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: "Job is not queued or failed",
    });
  });
});
