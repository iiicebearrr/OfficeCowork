import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import {
  SaveSectionMarkdownError,
  saveSectionMarkdown,
} from "@/src/lib/content/autosave";
import { optionalTrimmedString, readJsonObject } from "@/src/lib/http/json";
import { requestPreviewAfterAutosave } from "@/src/lib/review/branch-workflow";

const validationError = {
  error: "documentId, sectionId, and markdown are required",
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
    || !isNonEmptyString(body.sectionId)
    || typeof body.markdown !== "string"
  ) {
    return NextResponse.json(validationError, { status: 400 });
  }

  let saved;
  try {
    saved = await saveSectionMarkdown({
      documentId: documentId.trim(),
      branchId: optionalTrimmedString(body.branchId),
      sectionId: body.sectionId.trim(),
      markdown: body.markdown,
    });
  } catch (error) {
    if (error instanceof SaveSectionMarkdownError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }

  const userId = await getDevUserId();
  const job = await requestPreviewAfterAutosave({
    documentId: saved.documentId,
    branchId: saved.branchId,
    sectionId: saved.sectionId,
    userId,
  });

  return NextResponse.json({
    saveState: "saved_to_workspace",
    previewJobId: job.id,
  });
}
