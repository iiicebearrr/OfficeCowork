"use client";

import { Check, GitBranch, LockKeyhole, Menu } from "lucide-react";
import type { LockStatus, SaveStatus } from "./workbench-shell";

export function StatusBar({
  branchId,
  lockStatus,
  onAcquireLock,
  saveStatus,
}: {
  branchId: string;
  lockStatus: LockStatus;
  onAcquireLock: () => void;
  saveStatus: SaveStatus;
}) {
  const lockLabel = lockStatus.state === "acquiring"
    ? "acquiring"
    : lockStatus.state === "error"
      ? "error"
      : lockStatus.state === "active"
        ? "active"
        : "idle";

  return (
    <footer className="flex min-w-0 items-center justify-between gap-4 border-t border-[#dde3ea] bg-white px-4 text-xs text-slate-600">
      <div className="flex min-w-0 items-center gap-4">
        <span className="flex shrink-0 items-center gap-1.5">
          <GitBranch size={14} />
          Branch: {branchId}
        </span>
        <span className="hidden min-w-0 truncate sm:inline">
          {saveStatus.state === "dirty" ? "Unsaved markdown changes" : "No uncommitted changes"}
        </span>
        <span className="hidden shrink-0 items-center gap-1.5 text-emerald-700 sm:flex">
          <Check size={14} />
          {saveStatus.state === "saving" ? "Saving" : "Synced"}
        </span>
      </div>
      <div className="flex min-w-0 shrink-0 items-center gap-3">
        <span className={saveStatus.state === "error" ? "text-rose-700" : "text-emerald-700"}>
          Save: {saveStatus.state}
        </span>
        <span className={lockStatus.state === "error"
          ? "flex items-center gap-1.5 text-rose-700"
          : "flex items-center gap-1.5 text-amber-700"}
        >
          <LockKeyhole size={14} />
          Lock: {lockLabel}
        </span>
        {lockStatus.userId ? (
          <span className="hidden max-w-[180px] truncate text-slate-500 md:inline">
            Lock owner: {lockStatus.userId}
          </span>
        ) : null}
        {lockStatus.error ? (
          <span className="hidden max-w-[220px] truncate text-rose-700 lg:inline">
            Lock error: {lockStatus.error}
          </span>
        ) : null}
        <button
          aria-label="Acquire section lock"
          className="hidden rounded-md border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:inline-flex"
          disabled={lockStatus.state === "acquiring"}
          onClick={onAcquireLock}
          type="button"
        >
          Lock
        </button>
        <span className="hidden sm:inline">Live branch</span>
        <Menu className="hidden sm:block" size={14} />
      </div>
    </footer>
  );
}
