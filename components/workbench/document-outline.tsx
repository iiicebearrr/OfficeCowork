import {
  FileText,
  Filter,
  GitPullRequest,
  History,
  MessageSquare,
  MoreHorizontal,
  Plus,
} from "lucide-react";
import type { WorkbenchShellSection } from "./workbench-shell";

export function DocumentOutline({
  onSelectSection,
  sections,
  selectedSectionId,
}: {
  onSelectSection: (sectionId: string) => void;
  sections: WorkbenchShellSection[];
  selectedSectionId: string;
}) {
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
          <ol className="mt-4 space-y-1 text-sm">
            {sections.map((section) => (
              <li key={section.id}>
                <button
                  className={`w-full rounded-md px-3 py-2 text-left ${section.id === selectedSectionId ? "border-l-2 border-blue-600 bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-50"}`}
                  onClick={() => onSelectSection(section.id)}
                  style={{ paddingLeft: `${Math.max(section.level - 1, 0) * 12 + 12}px` }}
                  type="button"
                >
                  <span className={section.level === 1 ? "font-semibold" : ""}>
                    {section.title}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </aside>
  );
}
