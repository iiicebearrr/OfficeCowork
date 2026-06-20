import { pathToFileURL } from "node:url";
import { registerDevWorkerHandlers } from "@/src/lib/jobs/dev-handlers";
import { createJobRunner } from "@/src/lib/jobs/runner";
import { runNextJob } from "@/src/lib/jobs/worker";

export function createDevWorkerRunner() {
  return registerDevWorkerHandlers(createJobRunner());
}

const runner = createDevWorkerRunner();

export async function main() {
  let processed = 0;

  while (true) {
    const result = await runNextJob(runner);

    if (result.status === "idle") {
      if (processed === 0) {
        console.log("No queued jobs");
      }
      return;
    }

    processed += 1;
    console.log(JSON.stringify(result));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
