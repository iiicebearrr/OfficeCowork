import { NextResponse } from "next/server";

import { clearSessionUserId } from "@/src/lib/auth/session";

export async function POST(request: Request) {
  await clearSessionUserId();
  return NextResponse.redirect(new URL("/login", request.url));
}
