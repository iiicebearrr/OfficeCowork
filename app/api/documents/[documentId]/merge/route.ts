import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { optionalTrimmedString, readJsonObject } from "@/src/lib/http/json";
import { requestReviewMerge } from "@/src/lib/review/branch-workflow";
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

  const userId = await getDevUserId();
  let review;
  try {
    review = await getOrCreateOpenReview({
      documentId: documentId.trim(),
      branchId: body ? optionalTrimmedString(body.branchId) : undefined,
      requestedByUserId: userId,
    });
  } catch (error) {
    if (error instanceof ReviewWorkflowError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }

  const job = await requestReviewMerge({
    reviewId: review.id,
    userId,
  });

  return NextResponse.json({ mergeJobId: job.id });
}
