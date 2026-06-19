import type { Prisma } from "@prisma/client";
import type { JobType } from "@/src/lib/domain/types";
import { prisma } from "@/src/lib/prisma";

export interface EnqueueJobInput {
  type: JobType;
  payload: Prisma.InputJsonValue;
  createdByUserId?: string;
}

export async function enqueueJob({ type, payload, createdByUserId }: EnqueueJobInput) {
  return prisma.job.create({
    data: {
      type,
      payload,
      status: "queued",
      createdByUserId,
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
