import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { requestPreviewAfterAutosave } from "@/src/lib/review/branch-workflow";

export async function POST(
  request: Request,
  context: { params: Promise<{ branchId: string }> },
) {
  const userId = await getDevUserId();
  const { branchId } = await context.params;
  const body = await request.json();

  if (!body.documentId || !body.sectionId || typeof body.markdown !== "string") {
    return NextResponse.json({ error: "documentId, sectionId, and markdown are required" }, { status: 400 });
  }

  const job = await requestPreviewAfterAutosave({
    documentId: body.documentId,
    branchId,
    sectionId: body.sectionId,
    userId,
  });

  return NextResponse.json({
    saveState: "saved_to_workspace",
    previewJobId: job.id,
  });
}
