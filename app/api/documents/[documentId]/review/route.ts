import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { optionalTrimmedString, readJsonObject } from "@/src/lib/http/json";
import { PermissionDeniedError } from "@/src/lib/permissions/service";
import { getOrCreateOpenReview, ReviewWorkflowError } from "@/src/lib/review/reviews";

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await context.params;
  const body = await readJsonObject(request);

  if (!isNonEmptyString(documentId)) {
    return NextResponse.json({ error: "documentId is required" }, { status: 400 });
  }

  const trimmedDocumentId = documentId.trim();
  const userId = await getDevUserId();
  let review;

  try {
    review = await getOrCreateOpenReview({
      documentId: trimmedDocumentId,
      branchId: body ? optionalTrimmedString(body.branchId) : undefined,
      requestedByUserId: userId,
    });
  } catch (error) {
    if (error instanceof ReviewWorkflowError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof PermissionDeniedError) {
      return NextResponse.json({ error: "permission_denied" }, { status: error.status });
    }
    throw error;
  }

  return NextResponse.json({
    reviewId: review.id,
    documentId: review.documentId,
    branchId: review.branchId,
    requestedByUserId: review.requestedByUserId,
    status: review.status,
  });
}
