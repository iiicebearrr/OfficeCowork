import { NextResponse } from "next/server";
import { JobRunError, runJobById } from "@/src/lib/jobs/manual-runner";

export async function POST(
  _request: Request,
  context: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await context.params;

  try {
    const run = await runJobById(jobId);
    return NextResponse.json({ run });
  } catch (error) {
    if (error instanceof JobRunError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    throw error;
  }
}
