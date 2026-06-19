import type { JobHandler, QueuedJob } from "@/src/lib/jobs/types";

export function createJobRunner() {
  const handlers = new Map<QueuedJob["type"], JobHandler>();

  return {
    register<TPayload = unknown, TResult = unknown>(
      type: QueuedJob<TPayload>["type"],
      handler: JobHandler<TPayload, TResult>,
    ) {
      handlers.set(type, handler as JobHandler);
    },

    async run<TPayload = unknown>(job: QueuedJob<TPayload>) {
      const handler = handlers.get(job.type) as JobHandler<TPayload> | undefined;

      if (!handler) {
        throw new Error(`No handler registered for job type ${job.type}`);
      }

      return handler(job);
    },
  };
}
