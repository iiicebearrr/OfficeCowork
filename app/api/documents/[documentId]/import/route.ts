import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { enqueueJob } from "@/src/lib/jobs/queue";

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const userId = await getDevUserId();
  const { documentId } = await context.params;
  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file is required" }, { status: 400 });
  }

  const job = await enqueueJob({
    type: "docx_import",
    createdByUserId: userId,
    payload: { documentId, filename: file.name },
  });

  return NextResponse.json({ jobId: job.id });
}
