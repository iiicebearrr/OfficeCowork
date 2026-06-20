import { SendHorizontal, Sparkles } from "lucide-react";

export function AgentPanel() {
  return (
    <section className="min-h-0 border-r border-[#e5eaf0] p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Agent</h2>
        <span className="size-2 rounded-full bg-emerald-500" aria-label="Agent online" />
      </div>
      <p className="mt-2 text-xs text-slate-500">Policy Assistant</p>
      <div className="mt-3 space-y-2">
        {["Summarize Section 2.1", "Check definitions usage", "Suggest improvements"].map((action) => (
          <button
            className="flex w-full items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-left text-xs text-blue-700 hover:bg-blue-50"
            key={action}
            type="button"
          >
            <Sparkles size={14} />
            {action}
          </button>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-500">
        <span className="sr-only">Ask Agent</span>
        <input className="min-w-0 flex-1 outline-none" placeholder="Ask a question..." />
        <SendHorizontal size={14} />
      </label>
    </section>
  );
}
