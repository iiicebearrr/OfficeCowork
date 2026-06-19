import { describe, expect, it } from "vitest";
import { createJobRunner } from "@/src/lib/jobs/runner";

describe("job runner", () => {
  it("runs a registered handler", async () => {
    const runner = createJobRunner();
    runner.register("preview_build", async (job) => ({ ok: true, id: job.id }));

    const result = await runner.run({
      id: "job_1",
      type: "preview_build",
      payload: {},
      attempts: 0,
    });

    expect(result).toEqual({ ok: true, id: "job_1" });
  });

  it("throws for an unregistered handler", async () => {
    const runner = createJobRunner();
    await expect(runner.run({
      id: "job_1",
      type: "docx_import",
      payload: {},
      attempts: 0,
    })).rejects.toThrow("No handler registered for job type docx_import");
  });

  it("requires handlers to return promises", () => {
    const runner = createJobRunner();

    // @ts-expect-error Job handlers must be async.
    runner.register("preview_build", (job) => ({ ok: true, id: job.id }));
  });
});
