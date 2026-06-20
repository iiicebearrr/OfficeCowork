import { MessageCircle } from "lucide-react";

export function ReviewPanel() {
  return (
    <section className="min-h-0 border-r border-[#e5eaf0] p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Review</h2>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">2 open</span>
      </div>
      <div className="mt-3 space-y-2">
        {[
          ["Clarify renewal notice period", "2.2 Renewal", "AB"],
          ["Define Effective Date", "2.1 Term", "CD"],
        ].map(([title, section, initials]) => (
          <div className="rounded-md border border-slate-200 px-3 py-2" key={title}>
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-medium">{title}</p>
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-slate-100 text-[10px] text-slate-600">{initials}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">{section}</p>
          </div>
        ))}
      </div>
      <button className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs text-blue-700 hover:bg-blue-50" type="button">
        <MessageCircle size={14} />
        View all reviews
      </button>
    </section>
  );
}
