"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Bold,
  CheckSquare,
  Code2,
  Eye,
  Heading2,
  Image,
  Italic,
  Link,
  List,
  Pencil,
  Redo2,
  RefreshCw,
  Save,
  Strikethrough,
  Table2,
  ToggleLeft,
  ToggleRight,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { UiCopy } from "@/src/lib/ui/i18n";
import type { EditorFocusTarget, SaveStatus } from "./workbench-shell";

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
  autoSaveEnabled,
  autoSaveLabel,
  branchId,
  copy,
  documentId,
  editorFocusTarget,
  markdown,
  onChange,
  onSave,
  onToggleAutoSave,
  saveStatus,
  sectionTitle,
}: {
  autoSaveEnabled: boolean;
  autoSaveLabel: string;
  branchId: string;
  copy: UiCopy["workbench"];
  documentId: string;
  editorFocusTarget: EditorFocusTarget | null;
  markdown: string;
  onChange: (value: string) => void;
  onSave: () => void;
  onToggleAutoSave: () => void;
  saveStatus: SaveStatus;
  sectionTitle: string;
}) {
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const wordCount = markdown.trim()
    ? markdown.trim().split(/\s+/).length.toLocaleString()
    : "0";
  const lineCount = Math.max(markdown.split("\n").length, 12);
  const AutoSaveIcon = autoSaveEnabled ? ToggleRight : ToggleLeft;
  const isSaving = saveStatus.state === "saving";

  useEffect(() => {
    if (!editorFocusTarget) {
      return;
    }

    if (mode !== "edit") {
      setMode("edit");
      return;
    }

    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }

    const offset = offsetForLine(markdown, editorFocusTarget.line);
    const computedStyle = window.getComputedStyle(textarea);
    const lineHeight = Number.parseFloat(computedStyle.lineHeight) || 28;

    textarea.focus();
    textarea.setSelectionRange(offset, offset);
    textarea.scrollTop = Math.max(0, (editorFocusTarget.line - 1) * lineHeight - 80);
  }, [editorFocusTarget, markdown, mode]);

  return (
    <section className="grid h-full min-h-0 min-w-0 grid-rows-[48px_48px_minmax(0,1fr)_32px] bg-white">
      <div className="flex items-center justify-between border-b border-[#e5eaf0] px-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{copy.markdownEditor}</h2>
          <p className="truncate text-xs text-slate-500">
            {copy.editingPrefix} {sectionTitle} {copy.inDocument} {documentId} {copy.onBranch} {branchId}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div
            aria-label={copy.markdownEditor}
            className="inline-flex h-8 shrink-0 items-center rounded-lg bg-muted p-[3px] text-sm text-muted-foreground"
            role="tablist"
          >
            <button
              aria-selected={mode === "edit"}
              className={`inline-flex h-full items-center gap-1.5 rounded-md px-2 font-medium transition-colors ${mode === "edit" ? "bg-background text-foreground shadow-sm" : "text-foreground/60 hover:text-foreground"}`}
              onClick={() => setMode("edit")}
              role="tab"
              type="button"
            >
              <Pencil className="size-4" data-icon="inline-start" />
              {copy.markdownEditMode}
            </button>
            <button
              aria-selected={mode === "preview"}
              className={`inline-flex h-full items-center gap-1.5 rounded-md px-2 font-medium transition-colors ${mode === "preview" ? "bg-background text-foreground shadow-sm" : "text-foreground/60 hover:text-foreground"}`}
              onClick={() => setMode("preview")}
              role="tab"
              type="button"
            >
              <Eye className="size-4" data-icon="inline-start" />
              {copy.markdownPreviewMode}
            </button>
          </div>
          <Button
            aria-label={autoSaveLabel}
            aria-pressed={autoSaveEnabled}
            onClick={onToggleAutoSave}
            size="icon-sm"
            title={autoSaveLabel}
            type="button"
            variant={autoSaveEnabled ? "secondary" : "outline"}
          >
            <AutoSaveIcon data-icon="inline-start" />
          </Button>
          <Button
            aria-label={isSaving ? copy.savingCheckpoint : copy.save}
            disabled={isSaving}
            onClick={onSave}
            size="icon-sm"
            title={isSaving ? copy.savingCheckpoint : copy.save}
            type="button"
            variant="outline"
          >
            {isSaving ? (
              <RefreshCw className="animate-spin" data-icon="inline-start" />
            ) : (
              <Save data-icon="inline-start" />
            )}
          </Button>
        </div>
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
      {mode === "edit" ? (
        <div className="grid min-h-0 grid-cols-[48px_1fr] overflow-hidden">
          <div className="select-none border-r border-[#e5eaf0] bg-slate-50 px-3 py-4 text-right font-mono text-xs leading-7 text-slate-400">
            {Array.from({ length: lineCount }, (_, index) => (
              <div key={index}>{index + 1}</div>
            ))}
          </div>
          <textarea
            aria-label="Markdown section editor"
            className="min-h-0 min-w-0 resize-none overflow-auto bg-white p-4 font-mono text-sm leading-7 text-slate-950 outline-none"
            onChange={(event) => onChange(event.target.value)}
            ref={textareaRef}
            value={markdown}
          />
        </div>
      ) : (
        <MarkdownPreview copy={copy} markdown={markdown} />
      )}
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

function MarkdownPreview({
  copy,
  markdown,
}: {
  copy: UiCopy["workbench"];
  markdown: string;
}) {
  const content = useMemo(() => renderMarkdownPreview(markdown), [markdown]);

  return (
    <div
      aria-label={copy.markdownPreview}
      className="min-h-0 overflow-auto bg-white px-8 py-6 text-slate-900"
    >
      <article className="prose prose-slate max-w-none [&_*]:tracking-normal">
        {content.length > 0 ? content : (
          <p className="text-sm text-slate-500">{copy.noSectionSelected}</p>
        )}
      </article>
    </div>
  );
}

function renderMarkdownPreview(markdown: string): ReactNode[] {
  const elements: ReactNode[] = [];
  const lines = markdown.split("\n");
  let paragraph: string[] = [];
  let list: Array<{ text: string; ordered: boolean }> = [];
  let codeLines: string[] = [];
  let inCodeBlock = false;

  const flushParagraph = () => {
    if (paragraph.length === 0) {
      return;
    }

    elements.push(
      <p className="mb-4 text-sm leading-7 text-slate-700" key={`p-${elements.length}`}>
        {paragraph.join(" ")}
      </p>,
    );
    paragraph = [];
  };

  const flushList = () => {
    if (list.length === 0) {
      return;
    }

    const ordered = list[0]?.ordered ?? false;
    const items = list.map((item, index) => (
      <li className="pl-1" key={`${item.text}-${index}`}>
        {item.text}
      </li>
    ));

    elements.push(ordered ? (
      <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm leading-7 text-slate-700" key={`ol-${elements.length}`}>
        {items}
      </ol>
    ) : (
      <ul className="mb-4 list-disc space-y-1 pl-5 text-sm leading-7 text-slate-700" key={`ul-${elements.length}`}>
        {items}
      </ul>
    ));
    list = [];
  };

  const flushCode = () => {
    elements.push(
      <pre className="mb-4 overflow-auto rounded-md border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-800" key={`code-${elements.length}`}>
        <code>{codeLines.join("\n")}</code>
      </pre>,
    );
    codeLines = [];
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      if (inCodeBlock) {
        flushCode();
      } else {
        flushParagraph();
        flushList();
      }

      inCodeBlock = !inCodeBlock;
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading?.[2]) {
      flushParagraph();
      flushList();
      elements.push(renderHeading(heading[1].length, heading[2].trim(), elements.length));
      continue;
    }

    const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (unordered?.[1] || ordered?.[1]) {
      flushParagraph();
      const isOrdered = Boolean(ordered?.[1]);

      if (list.length > 0 && list[0]?.ordered !== isOrdered) {
        flushList();
      }

      list.push({
        text: (ordered?.[1] ?? unordered?.[1] ?? "").trim(),
        ordered: isOrdered,
      });
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    flushList();
    paragraph.push(line.trim());
  }

  if (inCodeBlock) {
    flushCode();
  }
  flushParagraph();
  flushList();

  return elements;
}

function renderHeading(level: number, text: string, key: number) {
  const classNames = [
    "mb-4 mt-0 text-2xl font-semibold text-slate-950",
    "mb-3 mt-6 text-xl font-semibold text-slate-950",
    "mb-3 mt-5 text-lg font-semibold text-slate-950",
    "mb-2 mt-4 text-base font-semibold text-slate-950",
    "mb-2 mt-4 text-sm font-semibold uppercase text-slate-700",
    "mb-2 mt-4 text-xs font-semibold uppercase text-slate-600",
  ];
  const className = classNames[Math.min(Math.max(level, 1), 6) - 1];

  switch (level) {
    case 1:
      return <h1 className={className} key={`h-${key}`}>{text}</h1>;
    case 2:
      return <h2 className={className} key={`h-${key}`}>{text}</h2>;
    case 3:
      return <h3 className={className} key={`h-${key}`}>{text}</h3>;
    case 4:
      return <h4 className={className} key={`h-${key}`}>{text}</h4>;
    case 5:
      return <h5 className={className} key={`h-${key}`}>{text}</h5>;
    default:
      return <h6 className={className} key={`h-${key}`}>{text}</h6>;
  }
}

function offsetForLine(markdown: string, line: number) {
  const targetLine = Math.max(1, line);
  let offset = 0;

  for (let currentLine = 1; currentLine < targetLine; currentLine += 1) {
    const nextBreak = markdown.indexOf("\n", offset);
    if (nextBreak === -1) {
      return markdown.length;
    }
    offset = nextBreak + 1;
  }

  return offset;
}
