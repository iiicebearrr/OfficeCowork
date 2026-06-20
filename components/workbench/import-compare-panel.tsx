"use client";

import { ArrowLeftRight } from "lucide-react";
import type { ImportStatus } from "./workbench-shell";

export function ImportComparePanel({
  onAcceptImport,
  status,
}: {
  onAcceptImport: () => void;
  status: ImportStatus;
}) {
  return (
    <section className="min-h-0 overflow-auto p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Import Compare</h2>
        <ArrowLeftRight className="text-slate-500" size={16} />
      </div>
      <select className="mt-3 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
        <option>Compare with main v12</option>
      </select>
      <div className="mt-3 grid grid-cols-3 divide-x divide-slate-200 rounded-md border border-slate-200 text-center">
        <div className="px-2 py-3">
          <div className="text-xs text-emerald-700">Added</div>
          <div className="text-lg font-semibold text-emerald-700">18</div>
        </div>
        <div className="px-2 py-3">
          <div className="text-xs text-amber-700">Modified</div>
          <div className="text-lg font-semibold text-amber-700">7</div>
        </div>
        <div className="px-2 py-3">
          <div className="text-xs text-rose-700">Deleted</div>
          <div className="text-lg font-semibold text-rose-700">3</div>
        </div>
      </div>
      <label className="mt-3 flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <input checked readOnly type="checkbox" />
        <span className="min-w-0 truncate">Accept 2.1 Term update</span>
      </label>
      <button
        className="mt-3 w-full rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        disabled={status.state === "loading"}
        onClick={onAcceptImport}
        type="button"
      >
        {status.state === "loading" ? "Accepting..." : "Accept selected sections"}
      </button>
      <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        {status.state === "idle" ? <p>Import result: idle</p> : null}
        {status.jobId ? <p>Import job: {status.jobId}</p> : null}
        {status.error ? <p className="break-words text-rose-700">Import error: {status.error}</p> : null}
      </div>
    </section>
  );
}
