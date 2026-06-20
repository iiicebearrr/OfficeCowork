import { describe, expect, it, vi } from "vitest";
import { runJobWithStatus } from "@/src/lib/jobs/worker";
import type { QueuedJob } from "@/src/lib/jobs/types";

const job: QueuedJob = {
  id: "job_1",
  type: "preview_build",
  payload: {},
  attempts: 1,
};

describe("job worker status orchestration", () => {
  it("marks claimed jobs succeeded when handlers resolve", async () => {
    const runner = {
      run: vi.fn(async () => ({ ok: true, bytes: 123 })),
    };
    const store = {
      succeedJob: vi.fn(),
      failJob: vi.fn(),
    };

    const result = await runJobWithStatus(job, runner, store);

    expect(result).toEqual({ status: "succeeded", result: { ok: true, bytes: 123 } });
    expect(store.succeedJob).toHaveBeenCalledWith("job_1", { ok: true, bytes: 123 });
    expect(store.failJob).not.toHaveBeenCalled();
  });

  it("marks claimed jobs failed when handlers reject", async () => {
    const error = new Error("boom");
    const runner = {
      run: vi.fn(async () => {
        throw error;
      }),
    };
    const store = {
      succeedJob: vi.fn(),
      failJob: vi.fn(),
    };

    const result = await runJobWithStatus(job, runner, store);

    expect(result).toEqual({ status: "failed", error: "boom" });
    expect(store.failJob).toHaveBeenCalledWith("job_1", error);
    expect(store.succeedJob).not.toHaveBeenCalled();
  });
});
