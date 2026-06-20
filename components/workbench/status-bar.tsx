"use client";

import { Check, GitBranch, LockKeyhole, Menu } from "lucide-react";
import type { UiCopy } from "@/src/lib/ui/i18n";
import type { LockStatus, SaveStatus } from "./workbench-shell";

export function StatusBar({
  branchId,
  copy,
  lockStatus,
  onAcquireLock,
  saveStatus,
}: {
  branchId: string;
  copy: UiCopy["workbench"];
  lockStatus: LockStatus;
  onAcquireLock: () => void;
  saveStatus: SaveStatus;
}) {
  const lockLabel = lockStatus.state === "acquiring"
    ? copy.lockStates.acquiring
    : lockStatus.state === "error"
      ? copy.lockStates.error
      : lockStatus.state === "active"
        ? copy.lockStates.active
        : copy.lockStates.idle;

  return (
    <footer className="flex min-w-0 items-center justify-between gap-4 border-t border-[#dde3ea] bg-white px-4 text-xs text-slate-600">
      <div className="flex min-w-0 items-center gap-4">
        <span className="flex shrink-0 items-center gap-1.5">
          <GitBranch size={14} />
          {copy.branch}: {branchId}
        </span>
        <span className="hidden min-w-0 truncate sm:inline">
          {saveStatus.state === "dirty" ? copy.statusUnsaved : copy.statusNoChanges}
        </span>
        <span className="hidden shrink-0 items-center gap-1.5 text-emerald-700 sm:flex">
          <Check size={14} />
          {saveStatus.state === "saving" ? copy.statusSaving : copy.statusSynced}
        </span>
      </div>
      <div className="flex min-w-0 shrink-0 items-center gap-3">
        <span className={saveStatus.state === "error" ? "text-rose-700" : "text-emerald-700"}>
          {copy.save}: {saveStatus.state}
        </span>
        <span className={lockStatus.state === "error"
          ? "flex items-center gap-1.5 text-rose-700"
          : "flex items-center gap-1.5 text-amber-700"}
        >
          <LockKeyhole size={14} />
          {copy.lock}: {lockLabel}
        </span>
        {lockStatus.userId ? (
          <span className="hidden max-w-[180px] truncate text-slate-500 md:inline">
            {copy.lockOwner}: {lockStatus.userId}
          </span>
        ) : null}
        {lockStatus.error ? (
          <span className="hidden max-w-[220px] truncate text-rose-700 lg:inline">
            {copy.lockError}: {lockStatus.error}
          </span>
        ) : null}
        <button
          aria-label={copy.acquireSectionLock}
          className="hidden rounded-md border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:inline-flex"
          disabled={lockStatus.state === "acquiring"}
          onClick={onAcquireLock}
          type="button"
        >
          {copy.lockButton}
        </button>
        <span className="hidden sm:inline">{copy.liveBranch}</span>
        <Menu className="hidden sm:block" size={14} />
      </div>
    </footer>
  );
}
