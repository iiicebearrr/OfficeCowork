import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { nextLockExpiry } from "@/src/lib/sections/locks";

interface LockRequestBody {
  documentId: string;
  branchId: string;
  sectionId: string;
}

export async function POST(request: Request) {
  const userId = await getDevUserId();
  const body = await request.json() as LockRequestBody;

  return NextResponse.json({
    lock: {
      documentId: body.documentId,
      branchId: body.branchId,
      sectionId: body.sectionId,
      userId,
      status: "active",
      expiresAt: nextLockExpiry(),
    },
  });
}
