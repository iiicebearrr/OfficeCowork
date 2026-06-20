import { ArrowLeftRight } from "lucide-react";

export function ImportComparePanel() {
  return (
    <section className="min-h-0 p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Import Compare</h2>
        <ArrowLeftRight className="text-slate-500" size={16} />
      </div>
      <select className="mt-3 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
        <option>Compare with main v12</option>
      </select>
      <div className="mt-3 grid grid-cols-3 divide-x divide-slate-200 rounded-md border border-slate-200 text-center">
        <div className="px-2 py-3">
          <div className="text-xs text-emerald-700">Added</div>
          <div className="text-lg font-semibold text-emerald-700">18</div>
        </div>
        <div className="px-2 py-3">
          <div className="text-xs text-amber-700">Modified</div>
          <div className="text-lg font-semibold text-amber-700">7</div>
        </div>
        <div className="px-2 py-3">
          <div className="text-xs text-rose-700">Deleted</div>
          <div className="text-lg font-semibold text-rose-700">3</div>
        </div>
      </div>
      <button className="mt-3 w-full rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700" type="button">
        View Changes
      </button>
    </section>
  );
}
