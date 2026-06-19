import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { enqueueJob } from "@/src/lib/jobs/queue";

export async function POST(
  request: Request,
  context: { params: Promise<{ importId: string }> },
) {
  const userId = await getDevUserId();
  const { importId } = await context.params;
  const body = await request.json();

  if (!Array.isArray(body.acceptedSectionIds)) {
    return NextResponse.json({ error: "acceptedSectionIds must be an array" }, { status: 400 });
  }

  const job = await enqueueJob({
    type: "docx_compare",
    createdByUserId: userId,
    payload: {
      importId,
      acceptedSectionIds: body.acceptedSectionIds,
    },
  });

  return NextResponse.json({ jobId: job.id });
}
