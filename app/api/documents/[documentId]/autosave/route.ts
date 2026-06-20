import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import {
  SaveSectionMarkdownError,
  saveSectionMarkdown,
} from "@/src/lib/content/autosave";
import { resolveDocumentBranch } from "@/src/lib/documents/branches";
import { readJsonObject } from "@/src/lib/http/json";
import {
  PermissionDeniedError,
  requirePermission,
} from "@/src/lib/permissions/service";
import { requestPreviewAfterAutosave } from "@/src/lib/review/branch-workflow";

const validationError = {
  error: "documentId, branchId, sectionId, and markdown are required",
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await context.params;
  const body = await readJsonObject(request);

  if (
    body === null
    || !isNonEmptyString(documentId)
    || !isNonEmptyString(body.branchId)
    || !isNonEmptyString(body.sectionId)
    || typeof body.markdown !== "string"
  ) {
    return NextResponse.json(validationError, { status: 400 });
  }

  if (body.branchId.trim() === "main") {
    return NextResponse.json({ error: "branchId must target a non-main branch" }, { status: 400 });
  }

  const trimmedDocumentId = documentId.trim();
  const trimmedBranchId = body.branchId.trim();
  const trimmedSectionId = body.sectionId.trim();
  const branch = await resolveDocumentBranch({
    documentId: trimmedDocumentId,
    branchIdOrName: trimmedBranchId,
  });

  if (!branch) {
    return NextResponse.json({ error: "Document branch not found" }, { status: 404 });
  }

  if (branch.name === "main") {
    return NextResponse.json({ error: "branchId must target a non-main branch" }, { status: 400 });
  }

  const userId = await getDevUserId();
  try {
    await requirePermission({
      userId,
      action: "edit",
      target: {
        documentId: trimmedDocumentId,
        branchId: branch.id,
        sectionId: trimmedSectionId,
      },
      allowDevFallbackWhenNoGrants: true,
    });
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      return NextResponse.json({ error: "permission_denied" }, { status: error.status });
    }

    throw error;
  }

  let saved;
  try {
    saved = await saveSectionMarkdown({
      documentId: trimmedDocumentId,
      branchId: branch.id,
      sectionId: trimmedSectionId,
      markdown: body.markdown,
    });
  } catch (error) {
    if (error instanceof SaveSectionMarkdownError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }

  const job = await requestPreviewAfterAutosave({
    documentId: saved.documentId,
    branchId: saved.branchId,
    sectionId: saved.sectionId,
    userId,
  });

  return NextResponse.json({
    saveState: "saved_to_workspace",
    previewJobId: job.id,
    checkpointCommit: saved.checkpointCommit,
  });
}
