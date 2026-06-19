import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";

export async function POST(
  request: Request,
  context: { params: Promise<{ branchId: string }> },
) {
  const userId = await getDevUserId();
  const { branchId } = await context.params;
  const body = await request.json();

  return NextResponse.json({
    reviewId: `review_${branchId}`,
    branchId,
    documentId: body.documentId,
    requestedByUserId: userId,
    status: "open",
  });
}
