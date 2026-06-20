"use client";

import { useRef, useState, type DragEvent } from "react";
import { ArrowLeftRight, FileText, Upload, X } from "lucide-react";
import type { ImportStatus } from "./workbench-shell";

export function ImportComparePanel({
  onAcceptImport,
  onRefreshImport,
  onToggleAcceptedSection,
  onUploadImport,
  selectedSectionTitle,
  status,
}: {
  onAcceptImport: () => void;
  onRefreshImport: () => void;
  onToggleAcceptedSection: (sectionId: string) => void;
  onUploadImport: (file: File) => void;
  selectedSectionTitle: string;
  status: ImportStatus;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  function updateFile(nextFile?: File | null) {
    setFile(nextFile ?? null);
  }

  function handleDrag(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(event.type === "dragenter" || event.type === "dragover");
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    updateFile(event.dataTransfer.files?.[0]);
  }

  return (
    <section className="min-h-0 overflow-auto p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Import Compare</h2>
        <ArrowLeftRight className="text-slate-500" size={16} />
      </div>
      <label className="sr-only" htmlFor="docx-import-file">Upload DOCX</label>
      <input
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        id="docx-import-file"
        onChange={(event) => updateFile(event.target.files?.[0])}
        ref={inputRef}
        type="file"
      />
      <div
        className={`mt-3 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-3 py-4 text-center text-xs transition duration-200 ${
          dragActive
            ? "border-emerald-500 bg-emerald-50 text-emerald-800"
            : "border-slate-300 bg-slate-50 text-slate-600 hover:border-slate-400 hover:bg-white"
        }`}
        onClick={() => inputRef.current?.click()}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        role="button"
        tabIndex={0}
      >
        <Upload className={dragActive ? "text-emerald-700" : "text-slate-500"} size={26} />
        <span className="mt-2 font-semibold text-slate-800">Upload DOCX</span>
        <span className="mt-1 text-slate-500">Drop a .docx here or browse</span>
      </div>
      {file ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
          <span className="flex min-w-0 items-center gap-2">
            <span className="grid size-7 shrink-0 place-items-center rounded-md bg-slate-100 text-slate-600">
              <FileText size={15} />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold text-slate-800">{file.name}</span>
              <span className="text-slate-500">{formatSize(file.size)}</span>
            </span>
          </span>
          <button
            aria-label="Remove file"
            className="grid size-7 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-rose-50 hover:text-rose-700"
            onClick={() => updateFile(null)}
            type="button"
          >
            <X size={14} />
          </button>
        </div>
      ) : null}
      <button
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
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
        className="mt-3 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
        disabled={!status.importId || status.state === "loading"}
        onClick={onRefreshImport}
        type="button"
      >
        Refresh compare
      </button>
      {status.comparison?.sections.length ? (
        <div className="mt-3 max-h-28 space-y-2 overflow-auto rounded-md border border-slate-200 bg-white p-2">
          {status.comparison.sections.map((section) => (
            <label
              className="flex items-start gap-2 rounded px-1 py-1 text-xs text-slate-700 hover:bg-slate-50"
              key={section.id}
            >
              <input
                checked={(status.acceptedSectionIds ?? []).includes(section.id)}
                className="mt-0.5"
                onChange={() => onToggleAcceptedSection(section.id)}
                type="checkbox"
              />
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {section.status} · {section.title}
                </span>
                <span className="block truncate text-slate-500">
                  {section.currentSectionId ?? "new"} → {section.importedSectionId ?? "removed"}
                </span>
              </span>
            </label>
          ))}
        </div>
      ) : null}
      <button
        className="mt-3 w-full rounded-md bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300"
        disabled={
          !status.importId
          || status.state === "loading"
          || !status.comparison
          || status.importState !== "compared"
          || (status.acceptedSectionIds?.length ?? 0) === 0
        }
        onClick={onAcceptImport}
        type="button"
      >
        {status.state === "loading" ? "Accepting..." : "Accept selected sections"}
      </button>
      <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        {status.state === "idle" ? <p>Import result: idle</p> : null}
        {status.importId ? <p>Import ID: {status.importId}</p> : null}
        {status.importState ? <p>Import status: {status.importState}</p> : null}
        {status.sourceFilename ? <p>Source: {status.sourceFilename}</p> : null}
        {status.jobId ? <p>Import job: {status.jobId}</p> : null}
        {status.error ? <p className="break-words text-rose-700">Import error: {status.error}</p> : null}
      </div>
    </section>
  );
}

function formatSize(bytes: number) {
  if (bytes === 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB"];
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** unitIndex).toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}
