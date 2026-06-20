import { FileText, Maximize2, Minus, MoreVertical, Plus, ZoomIn } from "lucide-react";

export function OfficePreview({
  documentId,
  markdown,
  title,
}: {
  documentId: string;
  markdown: string;
  title: string;
}) {
  return (
    <section className="grid min-h-0 min-w-0 grid-rows-[48px_48px_minmax(0,1fr)_32px] bg-[#f1f3f6]">
      <div className="flex items-center justify-between border-b border-[#dde3ea] bg-white px-4">
        <div>
          <h2 className="text-sm font-semibold">OnlyOffice Preview</h2>
          <p className="text-xs text-slate-500">Read-only DOCX snapshot for {documentId}</p>
        </div>
        <button aria-label="Preview options" className="grid size-8 place-items-center rounded-md text-slate-500 hover:bg-slate-50" title="Preview options" type="button">
          <MoreVertical size={16} />
        </button>
      </div>
      <div className="flex min-w-0 items-center gap-2 overflow-x-auto border-b border-[#dde3ea] bg-white px-3 text-slate-600">
        {[FileText, Minus, ZoomIn, Plus, Maximize2].map((Icon, index) => (
          <button
            aria-label={`Preview tool ${index + 1}`}
            className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-slate-100"
            key={index}
            title={`Preview tool ${index + 1}`}
            type="button"
          >
            <Icon size={16} />
          </button>
        ))}
        <span className="ml-auto shrink-0 rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-sm">100%</span>
      </div>
      <div className="min-h-0 overflow-auto p-5">
        <article className="mx-auto min-h-[560px] max-w-[560px] bg-white px-12 py-10 shadow-[0_1px_8px_rgba(15,23,42,0.16)]">
          <h3 className="text-xl font-semibold text-blue-800">{title}</h3>
          <div className="mt-5 space-y-3">
            {markdownPreviewLines(markdown).map((line, index) => (
              <p className="whitespace-pre-wrap text-sm leading-6 text-slate-800" key={`${line}-${index}`}>
                {line}
              </p>
            ))}
          </div>
        </article>
      </div>
      <footer className="flex items-center justify-between border-t border-[#dde3ea] bg-white px-4 text-xs text-slate-500">
        <span>Generated from Markdown</span>
        <span>English (United States)</span>
      </footer>
    </section>
  );
}

function markdownPreviewLines(markdown: string) {
  const lines = markdown
    .split("\n")
    .map((line) => line.replace(/^#{1,6}\s+/, "").trim())
    .filter(Boolean);

  return lines.length > 0 ? lines : ["No content in this section yet."];
}
