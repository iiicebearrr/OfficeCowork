import { headers } from "next/headers";

import { getSessionUserId } from "@/src/lib/auth/session";

export async function getDevUserId() {
  const sessionUser = await getSessionUserId();
  const headerUser = (await headers()).get("x-officecowork-user-id")?.trim();
  const envUser = process.env.DEV_USER_ID?.trim();

  return sessionUser || headerUser || envUser || "dev-user-admin";
}
