import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { prisma } from "@/src/lib/prisma";

export const OFFICECOWORK_SESSION_COOKIE = "officecowork_user_id";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

export async function getSessionUserId() {
  try {
    const cookieStore = await cookies();
    const value = cookieStore.get(OFFICECOWORK_SESSION_COOKIE)?.value.trim();
    return value || null;
  } catch {
    return null;
  }
}

export async function setSessionUserId(userId: string) {
  const normalized = userId.trim();
  if (!normalized) {
    throw new Error("userId is required");
  }

  const cookieStore = await cookies();
  cookieStore.set(OFFICECOWORK_SESSION_COOKIE, normalized, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });
}

export async function clearSessionUserId() {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(OFFICECOWORK_SESSION_COOKIE);
  } catch {
    // Unit tests may mock only request headers for legacy development paths.
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const userId = await getSessionUserId();
  if (!userId) {
    return null;
  }

  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
    },
  });
}

export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  return user;
}
