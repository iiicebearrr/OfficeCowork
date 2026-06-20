"use client";

import { useState } from "react";
import { SendHorizontal, Sparkles } from "lucide-react";
import type { AgentStatus } from "./workbench-shell";

export function AgentPanel({
  onRunAgent,
  status,
}: {
  onRunAgent: (instruction: string) => void;
  status: AgentStatus;
}) {
  const [instruction, setInstruction] = useState("");

  function submitInstruction(value = instruction) {
    const nextInstruction = value.trim();
    if (nextInstruction) {
      setInstruction(nextInstruction);
    }
    onRunAgent(nextInstruction);
  }

  return (
    <section className="min-h-0 overflow-auto border-r border-[#e5eaf0] p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Agent</h2>
        <span className="size-2 rounded-full bg-slate-300" aria-label="Agent status" />
      </div>
      <p className="mt-2 text-xs text-slate-500">Configured provider required</p>
      <div className="mt-3 space-y-2">
        {["Summarize current section", "Check terminology", "Suggest improvements"].map((action) => (
          <button
            className="flex w-full items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-left text-xs text-blue-700 hover:bg-blue-50"
            key={action}
            onClick={() => submitInstruction(action)}
            type="button"
          >
            <Sparkles size={14} />
            {action}
          </button>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-500 focus-within:border-blue-300">
        <span className="sr-only">Ask Agent</span>
        <input
          className="min-w-0 flex-1 outline-none"
          onChange={(event) => setInstruction(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submitInstruction();
            }
          }}
          placeholder="Ask a question..."
          value={instruction}
        />
        <button
          aria-label="Send agent instruction"
          className="grid size-6 shrink-0 place-items-center rounded-md text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={status.state === "running"}
          onClick={() => submitInstruction()}
          type="button"
        >
          <SendHorizontal size={14} />
        </button>
      </label>
      <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        {status.state === "idle" ? <p>Agent result: idle</p> : null}
        {status.state === "running" ? <p>Agent result: running</p> : null}
        {status.state === "success" ? (
          <div className="space-y-1">
            <p className="font-medium text-slate-800">Agent patch: {status.patchType}</p>
            <p>Diff additions: {status.additions ?? 0}</p>
            <p className="line-clamp-3 break-words text-slate-500">{status.summary}</p>
          </div>
        ) : null}
        {status.state === "error" ? (
          <p className="break-words text-rose-700">Agent error: {status.error}</p>
        ) : null}
      </div>
    </section>
  );
}
