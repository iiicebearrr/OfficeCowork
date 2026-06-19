import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { requestReviewMerge } from "@/src/lib/review/branch-workflow";

export async function POST(
  _request: Request,
  context: { params: Promise<{ reviewId: string }> },
) {
  const userId = await getDevUserId();
  const { reviewId } = await context.params;
  const job = await requestReviewMerge({ reviewId, userId });

  return NextResponse.json({ mergeJobId: job.id });
}
