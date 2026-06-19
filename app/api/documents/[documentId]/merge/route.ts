import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { requestReviewMerge } from "@/src/lib/review/branch-workflow";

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

  const userId = await getDevUserId();
  const job = await requestReviewMerge({
    reviewId: `review_${documentId.trim()}`,
    userId,
  });

  return NextResponse.json({ mergeJobId: job.id });
}
