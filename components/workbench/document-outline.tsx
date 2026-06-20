import {
  FileText,
  Filter,
  GitPullRequest,
  History,
  MessageSquare,
  MoreHorizontal,
  Plus,
} from "lucide-react";

const outline = [
  ["1. Introduction", ["1.1 Purpose", "1.2 Scope", "1.3 Definitions"]],
  ["2. Agreement", ["2.1 Term", "2.2 Renewal", "2.3 Termination"]],
  ["3. Obligations", ["3.1 Provider Obligations", "3.2 Customer Obligations", "3.3 Confidentiality"]],
  ["4. Payment", ["4.1 Fees", "4.2 Invoices", "4.3 Late Payments"]],
  ["5. Liability", ["5.1 Limitation of Liability", "5.2 Indemnification"]],
];

export function DocumentOutline() {
  return (
    <aside className="hidden min-h-0 border-r border-[#dde3ea] bg-white lg:grid lg:grid-cols-[60px_1fr]">
      <nav className="flex flex-col items-center gap-3 border-r border-[#e5eaf0] py-4 text-slate-500">
        {[
          ["Document", FileText],
          ["Branches", GitPullRequest],
          ["History", History],
          ["Comments", MessageSquare],
        ].map(([label, Icon], index) => (
          <button
            aria-label={label as string}
            className={`grid size-9 place-items-center rounded-md ${index === 0 ? "bg-blue-50 text-blue-700" : "hover:bg-slate-50"}`}
            key={label as string}
            title={label as string}
            type="button"
          >
            <Icon size={18} />
          </button>
        ))}
      </nav>
      <section className="min-h-0 overflow-auto">
        <div className="flex h-12 items-center justify-between border-b border-[#e5eaf0] px-4">
          <h2 className="text-sm font-semibold">Document Outline</h2>
          <div className="flex items-center gap-1 text-slate-500">
            <button aria-label="Add section" className="grid size-8 place-items-center rounded-md hover:bg-slate-50" title="Add section" type="button">
              <Plus size={16} />
            </button>
            <button aria-label="Outline options" className="grid size-8 place-items-center rounded-md hover:bg-slate-50" title="Outline options" type="button">
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>
        <div className="p-4">
          <label className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500">
            <span className="sr-only">Search outline</span>
            <Filter size={15} />
            <input
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
              placeholder="Search outline"
              type="search"
            />
          </label>
          <ol className="mt-4 space-y-4 text-sm">
            {outline.map(([title, children]) => (
              <li key={title as string}>
                <div className="font-semibold text-slate-900">{title}</div>
                <ol className="mt-2 space-y-1">
                  {(children as string[]).map((item) => (
                    <li
                      className={`rounded-md px-3 py-2 ${item === "2.1 Term" ? "border-l-2 border-blue-600 bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-50"}`}
                      key={item}
                    >
                      {item}
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </aside>
  );
}
