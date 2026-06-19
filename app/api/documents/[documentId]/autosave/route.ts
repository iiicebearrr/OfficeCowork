import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { requestPreviewAfterAutosave } from "@/src/lib/review/branch-workflow";

interface AutosaveBody {
  sectionId?: unknown;
  markdown?: unknown;
}

const validationError = {
  error: "documentId, sectionId, and markdown are required",
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

async function readBody(request: Request): Promise<AutosaveBody> {
  try {
    return await request.json() as AutosaveBody;
  } catch {
    return {};
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await context.params;
  const body = await readBody(request);

  if (!isNonEmptyString(documentId) || !isNonEmptyString(body.sectionId) || typeof body.markdown !== "string") {
    return NextResponse.json(validationError, { status: 400 });
  }

  const userId = await getDevUserId();
  const job = await requestPreviewAfterAutosave({
    documentId: documentId.trim(),
    sectionId: body.sectionId.trim(),
    userId,
  });

  return NextResponse.json({
    saveState: "saved_to_workspace",
    previewJobId: job.id,
  });
}
