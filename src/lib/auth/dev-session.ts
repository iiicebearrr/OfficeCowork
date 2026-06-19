import { headers } from "next/headers";

export async function getDevUserId() {
  const headerUser = (await headers()).get("x-officecowork-user-id")?.trim();
  const envUser = process.env.DEV_USER_ID?.trim();

  return headerUser || envUser || "dev-user-admin";
}
