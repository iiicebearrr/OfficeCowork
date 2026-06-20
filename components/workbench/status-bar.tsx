import { Check, GitBranch, LockKeyhole, Menu } from "lucide-react";

export function StatusBar() {
  return (
    <footer className="flex items-center justify-between border-t border-[#dde3ea] bg-white px-4 text-xs text-slate-600">
      <div className="flex min-w-0 items-center gap-5">
        <span className="flex items-center gap-1.5">
          <GitBranch size={14} />
          Branch: draft
        </span>
        <span className="hidden sm:inline">No uncommitted changes</span>
        <span className="hidden items-center gap-1.5 text-emerald-700 sm:flex">
          <Check size={14} />
          Synced
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <span className="text-emerald-700">Save: current</span>
        <span className="flex items-center gap-1.5 text-amber-700">
          <LockKeyhole size={14} />
          Lock: active
        </span>
        <span className="hidden sm:inline">v13</span>
        <Menu className="hidden sm:block" size={14} />
      </div>
    </footer>
  );
}
