import Link from "next/link";
import type { ReactNode } from "react";

import { AppShellNav } from "@/components/app-shell-nav";
import {
  getUiCopy,
  localizeShellDescription,
  localizeShellTitle,
  type UiLocale,
} from "@/src/lib/ui/i18n";

export interface AppShellUser {
  id: string;
  email: string;
  name: string;
}

export function AppShell({
  actions,
  children,
  description,
  hidePageHeader = false,
  locale,
  meta,
  title,
  user,
}: {
  actions?: ReactNode;
  children: ReactNode;
  description?: string;
  hidePageHeader?: boolean;
  locale?: UiLocale;
  meta?: string;
  title: string;
  user?: AppShellUser | null;
}) {
  const copy = getUiCopy(locale);
  const resolvedTitle = localizeShellTitle(title, copy);
  const resolvedDescription = localizeShellDescription(description, copy);
  const resolvedUser = user ?? {
    id: "dev-user-admin",
    email: "admin@officecowork.local",
    name: copy.locale === "en" ? "OfficeCowork Admin" : "OfficeCowork 管理员",
  };

  return (
    <>
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-30 focus:rounded-lg focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-foreground focus:shadow-lg"
        href="#main-content"
      >
        {copy.shell.skipToContent}
      </a>
      <main
        className="min-h-dvh bg-background text-foreground"
        id="main-content"
      >
        <header className="sticky top-0 z-20 border-b border-border bg-background/92 backdrop-blur">
          <div className="flex w-full max-w-none flex-col gap-4 px-3 py-4 sm:px-4 lg:flex-row lg:items-center lg:justify-between xl:px-5">
            <Link
              className="flex w-fit items-center gap-2 rounded-lg transition focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-px"
              href="/"
            >
              <span className="grid size-9 place-items-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-sm">
              OC
              </span>
              <span className="text-base font-semibold text-foreground">
                {copy.shell.brand}
              </span>
            </Link>
            <AppShellNav locale={copy.locale} user={resolvedUser} />
          </div>
        </header>
        <section className="w-full max-w-none px-3 py-4 sm:px-4 xl:px-5">
          {hidePageHeader ? null : (
            <div className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h1 className="text-2xl font-semibold leading-tight text-foreground sm:text-3xl">
                  {resolvedTitle}
                </h1>
                {resolvedDescription ? (
                  <p className="mt-2 max-w-[68ch] text-sm leading-6 text-muted-foreground">
                    {resolvedDescription}
                  </p>
                ) : null}
                {meta ? <p className="mt-3 text-xs font-medium text-muted-foreground">{meta}</p> : null}
              </div>
              {actions ? <div className="shrink-0">{actions}</div> : null}
            </div>
          )}
          <div className={hidePageHeader ? undefined : "mt-6"}>{children}</div>
        </section>
      </main>
    </>
  );
}
