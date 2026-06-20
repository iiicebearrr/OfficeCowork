import type { Prisma } from "@prisma/client";
import {
  claimNextJob,
  failJob as persistJobFailure,
  succeedJob as persistJobSuccess,
} from "@/src/lib/jobs/queue";
import type { QueuedJob } from "@/src/lib/jobs/types";

export interface JobRunnerLike {
  run(job: QueuedJob): Promise<unknown>;
}

export interface JobStatusStore {
  succeedJob(jobId: string, result: Prisma.InputJsonValue): Promise<unknown> | unknown;
  failJob(jobId: string, error: unknown): Promise<unknown> | unknown;
}

const defaultStatusStore: JobStatusStore = {
  succeedJob: persistJobSuccess,
  failJob: persistJobFailure,
};

export async function runJobWithStatus(
  job: QueuedJob,
  runner: JobRunnerLike,
  statusStore: JobStatusStore = defaultStatusStore,
) {
  try {
    const result = toJobResult(await runner.run(job));
    await statusStore.succeedJob(job.id, result);

    return { status: "succeeded" as const, result };
  } catch (error) {
    await statusStore.failJob(job.id, error);

    return { status: "failed" as const, error: normalizeJobError(error) };
  }
}

export async function runNextJob(
  runner: JobRunnerLike,
  statusStore: JobStatusStore = defaultStatusStore,
) {
  const job = await claimNextJob();

  if (!job) {
    return { status: "idle" as const };
  }

  return runJobWithStatus(job, runner, statusStore);
}

function toJobResult(result: unknown): Prisma.InputJsonValue {
  if (result === undefined) {
    return {};
  }

  return JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue;
}

function normalizeJobError(error: unknown) {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  if (typeof error === "string" && error.trim().length > 0) {
    return error;
  }

  return "Unknown job failure";
}
