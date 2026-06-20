"use client";

import {
  Bold,
  CheckSquare,
  Code2,
  Heading2,
  Image,
  Italic,
  Link,
  List,
  Redo2,
  Strikethrough,
  Table2,
  Undo2,
} from "lucide-react";
import type { UiCopy } from "@/src/lib/ui/i18n";
import type { SaveStatus } from "./workbench-shell";

const tools = [
  ["Undo", Undo2],
  ["Redo", Redo2],
  ["Bold", Bold],
  ["Italic", Italic],
  ["Strikethrough", Strikethrough],
  ["Code", Code2],
  ["Heading", Heading2],
  ["List", List],
  ["Task list", CheckSquare],
  ["Link", Link],
  ["Image", Image],
  ["Table", Table2],
];

export function MarkdownEditor({
  branchId,
  copy,
  documentId,
  markdown,
  onChange,
  onSave,
  saveStatus,
  sectionTitle,
}: {
  branchId: string;
  copy: UiCopy["workbench"];
  documentId: string;
  markdown: string;
  onChange: (value: string) => void;
  onSave: () => void;
  saveStatus: SaveStatus;
  sectionTitle: string;
}) {
  const wordCount = markdown.trim()
    ? markdown.trim().split(/\s+/).length.toLocaleString()
    : "0";

  return (
    <section className="grid min-h-0 min-w-0 grid-rows-[48px_48px_minmax(0,1fr)_32px] bg-white">
      <div className="flex items-center justify-between border-b border-[#e5eaf0] px-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{copy.markdownEditor}</h2>
          <p className="truncate text-xs text-slate-500">
            {copy.editingPrefix} {sectionTitle} {copy.inDocument} {documentId} {copy.onBranch} {branchId}
          </p>
        </div>
        <button
          className="inline-flex shrink-0 items-center rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={saveStatus.state === "saving"}
          onClick={onSave}
          type="button"
        >
          {saveStatus.state === "saving" ? copy.savingCheckpoint : copy.commitCheckpoint}
        </button>
      </div>
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto border-b border-[#e5eaf0] px-3 text-slate-600">
        {tools.map(([label, Icon]) => (
          <button
            aria-label={label as string}
            className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-slate-100 hover:text-slate-950"
            key={label as string}
            title={label as string}
            type="button"
          >
            <Icon size={16} />
          </button>
        ))}
      </div>
      <div className="grid min-h-0 grid-cols-[48px_1fr] overflow-hidden">
        <div className="select-none border-r border-[#e5eaf0] bg-slate-50 px-3 py-4 text-right font-mono text-xs leading-7 text-slate-400">
          {Array.from({ length: Math.max(markdown.split("\n").length, 12) }, (_, index) => (
            <div key={index}>{index + 1}</div>
          ))}
        </div>
        <textarea
          aria-label="Markdown section editor"
          className="min-h-0 min-w-0 resize-none overflow-auto bg-white p-4 font-mono text-sm leading-7 text-slate-950 outline-none"
          onChange={(event) => onChange(event.target.value)}
          value={markdown}
        />
      </div>
      <footer className="flex min-w-0 items-center justify-between gap-3 border-t border-[#e5eaf0] px-4 text-xs text-slate-500">
        <span className="shrink-0">{copy.lineColumn}</span>
        <span className="hidden shrink-0 sm:inline">{wordCount} {copy.words}</span>
        <span className="flex min-w-0 flex-1 items-center justify-center gap-2 overflow-hidden text-slate-600">
          <span className="truncate">
            {saveStatus.previewJobId
              ? `${copy.previewJob}: ${saveStatus.previewJobId}`
              : `${copy.previewJob}: ${copy.previewPending}`}
          </span>
          {saveStatus.checkpointCommit ? (
            <span className="hidden shrink-0 sm:inline">{copy.checkpoint}: {saveStatus.checkpointCommit}</span>
          ) : null}
          {saveStatus.error ? (
            <span className="truncate text-rose-700">{copy.saveError}: {saveStatus.error}</span>
          ) : null}
        </span>
        <span className="hidden shrink-0 md:inline">UTF-8</span>
        <span className="shrink-0">Markdown</span>
      </footer>
    </section>
  );
}
