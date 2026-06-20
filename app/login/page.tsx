import { redirect } from "next/navigation";

import { signInAction } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSessionUserId } from "@/src/lib/auth/session";
import { getUiCopy, getUiLocale } from "@/src/lib/ui/i18n";

function loginErrorMessage(error: string | string[] | undefined, copy: ReturnType<typeof getUiCopy>) {
  const code = Array.isArray(error) ? error[0] : error;
  if (code === "missing") {
    return copy.auth.missingIdentifier;
  }
  if (code === "not-found") {
    return copy.auth.userNotFound;
  }
  if (code === "expired") {
    return copy.auth.sessionExpired;
  }
  return null;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string | string[]; lang?: string | string[] }>;
}) {
  const params = await searchParams;
  const locale = getUiLocale(Array.isArray(params?.lang) ? params?.lang[0] : params?.lang);
  const copy = getUiCopy(locale);
  const userId = await getSessionUserId();

  if (userId) {
    redirect(locale === "en" ? "/?lang=en" : "/");
  }

  const error = loginErrorMessage(params?.error, copy);

  return (
    <main className="grid min-h-dvh bg-background text-foreground lg:grid-cols-[minmax(420px,0.42fr)_minmax(0,0.58fr)]">
      <section className="flex min-h-dvh flex-col justify-between border-r border-border bg-muted/30 px-6 py-6 sm:px-10">
        <div className="flex items-center gap-2">
          <div className="grid size-9 place-items-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
            OC
          </div>
          <span className="text-base font-semibold">OfficeCowork</span>
        </div>
        <div className="max-w-md">
          <p className="text-sm font-medium text-muted-foreground">Markdown first · OnlyOffice preview</p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-normal">
            {copy.auth.loginTitle}
          </h1>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            {copy.auth.loginBody}
          </p>
        </div>
        <div className="text-xs text-muted-foreground">
          main version baseline · reviewed merges · version tags
        </div>
      </section>
      <section className="flex min-h-dvh items-center justify-center px-6 py-10">
        <form
          action={signInAction}
          className="flex w-full max-w-sm flex-col gap-5 rounded-lg border border-border bg-card p-6 shadow-sm"
        >
          <input name="lang" type="hidden" value={locale} />
          <div className="flex flex-col gap-2">
            <Label htmlFor="identifier">{copy.auth.identifier}</Label>
            <Input
              autoComplete="username"
              autoFocus
              id="identifier"
              name="identifier"
              placeholder={copy.auth.identifierPlaceholder}
            />
            {error ? (
              <p className="text-sm font-medium text-destructive" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <Button type="submit">
            {copy.auth.signIn}
          </Button>
        </form>
      </section>
    </main>
  );
}
