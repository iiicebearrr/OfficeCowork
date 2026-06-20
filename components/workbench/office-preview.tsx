import { FileText, Maximize2, Minus, MoreVertical, Plus, ZoomIn } from "lucide-react";

export function OfficePreview({ documentId }: { documentId: string }) {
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
          <h3 className="text-xl font-semibold text-blue-800">2. Agreement</h3>
          <h4 className="mt-5 text-base font-semibold text-blue-700">2.1 Term</h4>
          <p className="mt-2 text-sm leading-6 text-slate-800">
            This Agreement shall commence on the Effective Date and shall continue
            for an initial term of twelve months, unless earlier terminated in
            accordance with Section 2.3.
          </p>
          <p className="mt-4 text-sm leading-6 text-slate-800">
            The term may be extended for successive renewal periods upon mutual
            written agreement of the parties.
          </p>
          <div className="mt-5 border border-blue-200 bg-blue-50 px-4 py-3 text-sm leading-5 text-slate-700">
            Renewal is not automatic and is subject to mutual agreement and
            applicable pricing.
          </div>
          <h4 className="mt-6 text-base font-semibold text-blue-700">2.2 Renewal</h4>
          <p className="mt-2 text-sm leading-6 text-slate-800">
            Either party may request renewal no later than thirty days prior to
            the end of the then-current term.
          </p>
        </article>
      </div>
      <footer className="flex items-center justify-between border-t border-[#dde3ea] bg-white px-4 text-xs text-slate-500">
        <span>Page 3 of 18</span>
        <span>English (United States)</span>
      </footer>
    </section>
  );
}
