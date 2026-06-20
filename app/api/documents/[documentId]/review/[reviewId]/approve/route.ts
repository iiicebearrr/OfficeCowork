import { NextResponse } from "next/server";

import { getDevUserId } from "@/src/lib/auth/dev-session";
import { PermissionDeniedError } from "@/src/lib/permissions/service";
import { approveReview, ReviewWorkflowError } from "@/src/lib/review/reviews";

export async function POST(
  _request: Request,
  context: { params: Promise<{ documentId: string; reviewId: string }> },
) {
  const { documentId, reviewId } = await context.params;
  const userId = await getDevUserId();

  try {
    const review = await approveReview({
      documentId,
      reviewId,
      reviewerUserId: userId,
    });

    return NextResponse.json({
      reviewId: review.id,
      status: review.status,
      reviewerUserId: review.reviewerUserId,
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
}
