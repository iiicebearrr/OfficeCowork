import { claimNextJob } from "@/src/lib/jobs/queue";
import { createJobRunner } from "@/src/lib/jobs/runner";

const runner = createJobRunner();

runner.register("docx_import", async (job) => ({
  ok: true,
  handledBy: "dev-worker",
  type: job.type,
}));

runner.register("preview_build", async (job) => ({
  ok: true,
  handledBy: "dev-worker",
  type: job.type,
}));

async function main() {
  const job = await claimNextJob();

  if (!job) {
    console.log("No queued jobs");
    return;
  }

  const result = await runner.run(job);
  console.log(JSON.stringify(result));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
