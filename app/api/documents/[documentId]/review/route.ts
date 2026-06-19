import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await context.params;

  if (!isNonEmptyString(documentId)) {
    return NextResponse.json({ error: "documentId is required" }, { status: 400 });
  }

  const trimmedDocumentId = documentId.trim();
  const userId = await getDevUserId();

  return NextResponse.json({
    reviewId: `review_${trimmedDocumentId}`,
    documentId: trimmedDocumentId,
    requestedByUserId: userId,
    status: "open",
  });
}
