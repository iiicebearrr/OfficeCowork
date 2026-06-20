"use server";

import { redirect } from "next/navigation";

import { clearSessionUserId, setSessionUserId } from "@/src/lib/auth/session";
import { prisma } from "@/src/lib/prisma";
import { getUiLocale, withUiLocale } from "@/src/lib/ui/i18n";

function redirectToLoginWithError(error: string, localeInput: FormDataEntryValue | null): never {
  const locale = getUiLocale(typeof localeInput === "string" ? localeInput : null);
  const href = withUiLocale("/login", locale);
  const separator = href.includes("?") ? "&" : "?";
  redirect(`${href}${separator}error=${encodeURIComponent(error)}`);
}

export async function signInAction(formData: FormData) {
  const identifier = String(formData.get("identifier") ?? "").trim();
  const localeInput = formData.get("lang");

  if (!identifier) {
    redirectToLoginWithError("missing", localeInput);
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { id: identifier },
        { email: identifier },
      ],
    },
    select: {
      id: true,
    },
  });

  if (!user) {
    redirectToLoginWithError("not-found", localeInput);
  }

  await setSessionUserId(user.id);
  redirect(withUiLocale("/", getUiLocale(typeof localeInput === "string" ? localeInput : null)));
}

export async function signOutAction() {
  await clearSessionUserId();
  redirect("/login");
}
