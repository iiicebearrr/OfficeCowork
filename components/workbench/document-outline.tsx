import { Filter, MoreHorizontal, Plus } from "lucide-react";
import type { UiCopy } from "@/src/lib/ui/i18n";
import type { WorkbenchShellSection } from "./workbench-shell";

export function DocumentOutline({
  copy,
  onSelectSection,
  sections,
  selectedSectionId,
}: {
  copy: UiCopy["workbench"];
  onSelectSection: (sectionId: string, line?: number) => void;
  sections: WorkbenchShellSection[];
  selectedSectionId: string;
}) {
  return (
    <aside className="grid h-full min-h-0 border-r border-[#dde3ea] bg-white">
      <section className="min-h-0 overflow-auto">
        <div className="flex h-12 items-center justify-between border-b border-[#e5eaf0] px-4">
          <h2 className="text-sm font-semibold">{copy.documentOutline}</h2>
          <div className="flex items-center gap-1 text-slate-500">
            <button aria-label={copy.addSection} className="grid size-8 place-items-center rounded-md hover:bg-slate-50" title={copy.addSection} type="button">
              <Plus size={16} />
            </button>
            <button aria-label={copy.outlineOptions} className="grid size-8 place-items-center rounded-md hover:bg-slate-50" title={copy.outlineOptions} type="button">
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>
        <div className="p-4">
          <label className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500">
            <span className="sr-only">{copy.searchOutline}</span>
            <Filter size={15} />
            <input
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
              placeholder={copy.searchOutline}
              type="search"
            />
          </label>
          <ol className="mt-4 space-y-1 text-sm">
            {sections.map((section) => {
              const nestedHeadings = (section.outlineItems ?? []).filter((item, index) => (
                index !== 0 || item.title !== section.title
              ));

              return (
                <li key={section.id}>
                  <button
                    className={`w-full rounded-md px-3 py-2 text-left ${section.id === selectedSectionId ? "border-l-2 border-blue-600 bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-50"}`}
                    onClick={() => onSelectSection(section.id, section.outlineItems?.[0]?.line)}
                    style={{ paddingLeft: `${Math.max(section.level - 1, 0) * 12 + 12}px` }}
                    type="button"
                  >
                    <span className={section.level === 1 ? "font-semibold" : ""}>
                      {section.title}
                    </span>
                  </button>
                  {nestedHeadings.length > 0 ? (
                    <ol className="mt-1 space-y-1">
                      {nestedHeadings.map((item) => (
                        <li key={`${section.id}-${item.id}`}>
                          <button
                            className={`w-full rounded-md px-3 py-1.5 text-left text-slate-600 hover:bg-slate-50 ${section.id === selectedSectionId ? "hover:text-blue-800" : ""}`}
                            onClick={() => onSelectSection(section.id, item.line)}
                            style={{ paddingLeft: `${Math.max(item.level - 1, 0) * 12 + 20}px` }}
                            type="button"
                          >
                            <span className={item.level <= 2 ? "font-medium" : ""}>
                              {item.title}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
      </section>
    </aside>
  );
}
