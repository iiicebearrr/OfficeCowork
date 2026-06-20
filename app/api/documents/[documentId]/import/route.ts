import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import {
  isFileUpload,
  persistDocxUpload,
  UploadValidationError,
} from "@/src/lib/import/uploads";
import { enqueueJob } from "@/src/lib/jobs/queue";

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const userId = await getDevUserId();
  const { documentId } = await context.params;
  const formData = await request.formData();
  const file = formData.get("file");

  if (!isFileUpload(file)) {
    return NextResponse.json({ error: "file is required" }, { status: 400 });
  }

  let upload;
  try {
    upload = await persistDocxUpload(file, { documentId });
  } catch (error) {
    if (error instanceof UploadValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    throw error;
  }

  const job = await enqueueJob({
    type: "docx_import",
    createdByUserId: userId,
    payload: {
      documentId: upload.documentId,
      filename: upload.filename,
      uploadPath: upload.uploadPath,
      size: upload.size,
      contentType: upload.contentType,
    },
  });

  return NextResponse.json({ jobId: job.id });
}
