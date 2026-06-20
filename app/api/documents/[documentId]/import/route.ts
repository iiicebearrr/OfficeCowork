import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { resolveDocumentBranch } from "@/src/lib/documents/branches";
import {
  isFileUpload,
  persistDocxUpload,
  UploadValidationError,
} from "@/src/lib/import/uploads";
import { enqueueJob } from "@/src/lib/jobs/queue";
import {
  PermissionDeniedError,
  requirePermission,
} from "@/src/lib/permissions/service";
import { prisma } from "@/src/lib/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const userId = await getDevUserId();
  const { documentId } = await context.params;
  const formData = await request.formData();
  const file = formData.get("file");
  const branchId = formData.get("branchId");

  if (!isFileUpload(file)) {
    return NextResponse.json({ error: "file is required" }, { status: 400 });
  }

  if (typeof branchId !== "string" || !branchId.trim()) {
    return NextResponse.json({ error: "branchId is required" }, { status: 400 });
  }

  const normalizedDocumentId = documentId.trim();
  const branch = await resolveDocumentBranch({
    documentId: normalizedDocumentId,
    branchIdOrName: branchId.trim(),
  });

  if (!branch) {
    return NextResponse.json({ error: "Document branch not found" }, { status: 404 });
  }

  if (branch.name === "main") {
    return NextResponse.json({ error: "branchId must target a non-main branch" }, { status: 400 });
  }

  try {
    await requirePermission({
      userId,
      action: "edit",
      target: {
        documentId: normalizedDocumentId,
        branchId: branch.id,
      },
      allowDevFallbackWhenNoGrants: true,
    });
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      return NextResponse.json({ error: "permission_denied" }, { status: error.status });
    }
    throw error;
  }

  let upload;
  try {
    upload = await persistDocxUpload(file, { documentId: normalizedDocumentId });
  } catch (error) {
    if (error instanceof UploadValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    throw error;
  }

  const importSession = await prisma.importSession.create({
    data: {
      documentId: upload.documentId,
      branchId: branch.id,
      uploadedByUserId: userId,
      status: "uploaded",
      sourceFilename: upload.filename,
      snapshotPath: upload.uploadPath,
    },
  });

  const job = await enqueueJob({
    type: "docx_import",
    documentId: upload.documentId,
    createdByUserId: userId,
    payload: {
      importId: importSession.id,
      documentId: upload.documentId,
      branchId: branch.id,
      filename: upload.filename,
      uploadPath: upload.uploadPath,
      size: upload.size,
      contentType: upload.contentType,
    },
  });

  return NextResponse.json({ importId: importSession.id, jobId: job.id });
}
