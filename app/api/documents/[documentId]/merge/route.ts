import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { readJsonObject } from "@/src/lib/http/json";
import {
  PermissionDeniedError,
  requirePermission,
} from "@/src/lib/permissions/service";
import { requestReviewMerge } from "@/src/lib/review/branch-workflow";
import { getMergeableReview, ReviewWorkflowError } from "@/src/lib/review/reviews";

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

  let review;

  if (body === null || !isNonEmptyString(body.reviewId)) {
    return NextResponse.json({ error: "reviewId is required" }, { status: 400 });
  }

  try {
    review = await getMergeableReview({
      documentId: documentId.trim(),
      reviewId: body.reviewId.trim(),
    });
  } catch (error) {
    if (error instanceof ReviewWorkflowError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }

  const userId = await getDevUserId();
  try {
    await requirePermission({
      userId,
      action: "merge",
      target: {
        documentId: documentId.trim(),
        branchId: review.branchId,
      },
      allowDevFallbackWhenNoGrants: true,
    });
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      return NextResponse.json({ error: "permission_denied" }, { status: error.status });
    }
    throw error;
  }

  const job = await requestReviewMerge({
    documentId: documentId.trim(),
    reviewId: review.id,
    userId,
  });

  return NextResponse.json({ mergeJobId: job.id });
}
