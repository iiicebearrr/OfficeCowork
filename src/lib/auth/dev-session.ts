import { headers } from "next/headers";

export async function getDevUserId() {
  const headerUser = (await headers()).get("x-officecowork-user-id");
  return headerUser ?? process.env.DEV_USER_ID ?? "dev-user-admin";
}
