"use client";

import { useState } from "react";
import { ArrowLeftRight, Upload } from "lucide-react";
import type { ImportStatus } from "./workbench-shell";

export function ImportComparePanel({
  onAcceptImport,
  onUploadImport,
  selectedSectionTitle,
  status,
}: {
  onAcceptImport: () => void;
  onUploadImport: (file: File) => void;
  selectedSectionTitle: string;
  status: ImportStatus;
}) {
  const [file, setFile] = useState<File | null>(null);

  return (
    <section className="min-h-0 overflow-auto p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Import Compare</h2>
        <ArrowLeftRight className="text-slate-500" size={16} />
      </div>
      <label className="mt-3 block rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs text-slate-600">
        <span className="font-medium text-slate-700">Upload DOCX</span>
        <input
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="mt-2 block w-full text-xs"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          type="file"
        />
      </label>
      <button
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
        disabled={!file || status.state === "loading"}
        onClick={() => {
          if (file) {
            onUploadImport(file);
          }
        }}
        type="button"
      >
        <Upload size={14} />
        {status.state === "loading" ? "Uploading..." : "Upload for compare"}
      </button>
      <div className="mt-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
        Selected section: <span className="font-medium text-slate-800">{selectedSectionTitle}</span>
      </div>
      <button
        className="mt-3 w-full rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        disabled={!status.importId || status.state === "loading"}
        onClick={onAcceptImport}
        type="button"
      >
        {status.state === "loading" ? "Accepting..." : "Accept selected sections"}
      </button>
      <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        {status.state === "idle" ? <p>Import result: idle</p> : null}
        {status.importId ? <p>Import ID: {status.importId}</p> : null}
        {status.jobId ? <p>Import job: {status.jobId}</p> : null}
        {status.error ? <p className="break-words text-rose-700">Import error: {status.error}</p> : null}
      </div>
    </section>
  );
}
