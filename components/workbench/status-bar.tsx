"use client";

import { Check, CircleAlert, GitBranch, Save } from "lucide-react";
import type { UiCopy, UiLocale } from "@/src/lib/ui/i18n";
import type { SaveStatus } from "./workbench-shell";

export function StatusBar({
  copy,
  hasUnsavedChanges,
  locale,
  saveStatus,
  syncLabel,
  versionLabel,
  versionName,
}: {
  copy: UiCopy["workbench"];
  hasUnsavedChanges: boolean;
  locale: UiLocale;
  saveStatus: SaveStatus;
  syncLabel: string;
  versionLabel: string;
  versionName: string;
}) {
  const hasError = saveStatus.state === "error";
  const syncState = saveStatus.state === "saving"
    ? copy.statusSaving
    : hasError
      ? locale === "en" ? "Error" : "错误"
      : copy.statusSynced;
  const saveState = hasError
    ? saveStatus.error ?? copy.saveError
    : saveStatus.state === "dirty"
      ? copy.statusUnsaved
      : saveStatus.state === "saving"
        ? copy.statusSaving
        : copy.statusNoChanges;
  const versionDisplay = hasUnsavedChanges ? `${versionName} *` : versionName;

  return (
    <footer className="flex min-w-0 items-center justify-between gap-4 border-t border-[#dde3ea] bg-white px-4 text-xs text-slate-600">
      <span className={hasError ? "flex shrink-0 items-center gap-1.5 text-rose-700" : "flex shrink-0 items-center gap-1.5 text-emerald-700"}>
        {hasError ? <CircleAlert size={14} /> : <Check size={14} />}
        <span>{`${syncLabel}: ${syncState}`}</span>
      </span>
      <span className={hasError ? "flex min-w-0 items-center gap-1.5 truncate text-rose-700" : "flex min-w-0 items-center gap-1.5 truncate"}>
        <Save size={14} />
        <span>{`${copy.save}: ${saveState}`}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <GitBranch size={14} />
        <span>{`${versionLabel}: ${versionDisplay}`}</span>
      </span>
    </footer>
  );
}
