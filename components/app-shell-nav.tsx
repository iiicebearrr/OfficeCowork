"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ClipboardList, FileText, Languages, LogOut, UserRound } from "lucide-react";

import type { AppShellUser } from "@/components/app-shell";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { getUiCopy, type UiLocale } from "@/src/lib/ui/i18n";

export function AppShellNav({
  locale,
  user,
}: {
  locale: UiLocale;
  user: AppShellUser;
}) {
  const pathname = usePathname() ?? "/";
  const searchParams = useSearchParams();
  const copy = getUiCopy(locale);
  const navItems = [
    { href: "/", label: copy.shell.nav.documents, icon: FileText },
    { href: "/tasks", label: copy.shell.nav.tasks, icon: ClipboardList },
  ];

  function hrefWithLocale(href: string, nextLocale = locale) {
    const params = new URLSearchParams(searchParams?.toString());
    if (nextLocale === "en") {
      params.set("lang", "en");
    } else {
      params.delete("lang");
    }
    const query = params.toString();
    return query ? `${href}?${query}` : href;
  }

  function isActive(href: string) {
    if (href === "/") {
      return pathname === "/" || pathname === "/documents" || pathname.startsWith("/documents/");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const displayName = user.name.trim() || user.email.trim() || "User";
  const avatarInitial = Array.from(displayName)[0]?.toLocaleUpperCase(copy.locale) ?? "U";

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <nav aria-label={copy.shell.navLabel} className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/40 p-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);

          return (
            <Button
              asChild
              className={cn(active && "shadow-sm")}
              key={item.href}
              size="sm"
              variant={active ? "secondary" : "ghost"}
            >
              <Link aria-current={active ? "page" : undefined} href={hrefWithLocale(item.href)}>
                <Icon data-icon="inline-start" />
                {item.label}
              </Link>
            </Button>
          );
        })}
      </nav>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/40 p-1">
          <Languages className="ml-1 text-muted-foreground" />
          <Button asChild size="sm" variant={locale === "zh-CN" ? "secondary" : "ghost"}>
            <Link href={hrefWithLocale(pathname, "zh-CN")}>中文</Link>
          </Button>
          <Button asChild size="sm" variant={locale === "en" ? "secondary" : "ghost"}>
            <Link href={hrefWithLocale(pathname, "en")}>EN</Link>
          </Button>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label={`${copy.shell.profile}: ${displayName}`}
              className="rounded-full p-0"
              size="icon-lg"
              variant="outline"
            >
              <Avatar aria-hidden="true" size="sm">
                <AvatarFallback>{avatarInitial}</AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel>{copy.shell.signedInAs}</DropdownMenuLabel>
            <DropdownMenuGroup>
              <DropdownMenuItem>
                <UserRound />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{user.name}</span>
                  <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                </span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <form action="/login/sign-out" method="post">
              <DropdownMenuItem asChild variant="destructive">
                <button className="w-full" type="submit">
                  <LogOut data-icon="inline-start" />
                  {copy.shell.signOut}
                </button>
              </DropdownMenuItem>
            </form>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
