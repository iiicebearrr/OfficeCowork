import type { JobType } from "@/src/lib/domain/types";

export interface QueuedJob<TPayload = unknown> {
  id: string;
  type: JobType;
  payload: TPayload;
  attempts: number;
}

export type JobHandler<TPayload = unknown> = (
  job: QueuedJob<TPayload>,
) => Promise<unknown>;
