import { Prisma } from "@prisma/client";
import type { JobStatus, JobType } from "@/src/lib/domain/types";
import { prisma } from "@/src/lib/prisma";

export interface EnqueueJobInput {
  type: JobType;
  payload: Prisma.InputJsonValue;
  documentId?: string;
  createdByUserId?: string;
}

export async function enqueueJob({ type, payload, documentId, createdByUserId }: EnqueueJobInput) {
  return prisma.job.create({
    data: {
      documentId,
      type,
      payload,
      status: "queued",
      createdByUserId,
    },
  });
}

export async function completeJob(
  jobId: string,
  result: Prisma.InputJsonValue = {},
) {
  return prisma.job.update({
    where: { id: jobId },
    data: {
      status: "succeeded",
      result,
      error: null,
      finishedAt: new Date(),
    },
  });
}

export const succeedJob = completeJob;

export async function failJob(jobId: string, error: unknown) {
  return prisma.job.update({
    where: { id: jobId },
    data: {
      status: "failed",
      result: Prisma.JsonNull,
      error: normalizeJobError(error),
      finishedAt: new Date(),
    },
  });
}

export async function claimNextJob() {
  while (true) {
    const nextJob = await prisma.job.findFirst({
      where: { status: "queued" },
      orderBy: { createdAt: "asc" },
    });

    if (!nextJob) {
      return null;
    }

    const claimed = await prisma.job.updateMany({
      where: {
        id: nextJob.id,
        status: "queued",
      },
      data: {
        status: "running",
        attempts: { increment: 1 },
        startedAt: new Date(),
      },
    });

    if (claimed.count === 0) {
      continue;
    }

    return prisma.job.findUniqueOrThrow({
      where: { id: nextJob.id },
    });
  }
}

export interface JobListItem {
  id: string;
  type: JobType;
  status: JobStatus;
  attempts: number;
  payload: unknown;
  result: unknown;
  error: string | null;
  documentTitle: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export async function listRecentJobs(limit = 50): Promise<JobListItem[]> {
  const jobs = await prisma.job.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      document: {
        select: {
          title: true,
        },
      },
    },
  });

  return jobs.map((job) => ({
    id: job.id,
    type: job.type,
    status: job.status,
    attempts: job.attempts,
    payload: job.payload,
    result: job.result,
    error: job.error,
    documentTitle: job.document?.title ?? null,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    startedAt: job.startedAt?.toISOString() ?? null,
    finishedAt: job.finishedAt?.toISOString() ?? null,
  }));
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
