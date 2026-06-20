import { claimJobById } from "@/src/lib/jobs/queue";
import { registerDevWorkerHandlers } from "@/src/lib/jobs/dev-handlers";
import { createJobRunner } from "@/src/lib/jobs/runner";
import { runJobWithStatus } from "@/src/lib/jobs/worker";

export class JobRunError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 = 400) {
    super(message);
    this.name = "JobRunError";
  }
}

export async function runJobById(jobId: string) {
  const normalizedJobId = jobId.trim();
  if (!normalizedJobId) {
    throw new JobRunError("jobId is required", 400);
  }

  const job = await claimJobById(normalizedJobId);
  if (!job) {
    throw new JobRunError("Job is not queued or failed", 409);
  }

  const runner = registerDevWorkerHandlers(createJobRunner());
  return runJobWithStatus(job, runner);
}
