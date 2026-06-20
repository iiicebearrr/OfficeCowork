import {
  Bell,
  GitBranch,
  Menu,
  Search,
  ShieldCheck,
  Star,
  Users,
} from "lucide-react";
import { AgentPanel } from "./agent-panel";
import { DocumentOutline } from "./document-outline";
import { ImportComparePanel } from "./import-compare-panel";
import { MarkdownEditor } from "./markdown-editor";
import { OfficePreview } from "./office-preview";
import { ReviewPanel } from "./review-panel";
import { StatusBar } from "./status-bar";

export function WorkbenchShell({ documentId }: { documentId: string }) {
  return (
    <div className="grid h-screen overflow-hidden grid-rows-[64px_minmax(0,1fr)_34px] bg-[#f4f6f8] text-[#111827]">
      <header className="flex min-w-0 items-center justify-between border-b border-[#dde3ea] bg-white px-4">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="grid size-8 place-items-center rounded-md bg-blue-600 text-sm font-semibold text-white">
              OC
            </div>
            <span className="text-lg font-semibold text-blue-700">OfficeCowork</span>
          </div>
          <button
            aria-label="Toggle navigation"
            className="grid size-9 place-items-center rounded-md border border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50"
            title="Toggle navigation"
            type="button"
          >
            <Menu size={18} />
          </button>
          <div className="hidden min-w-0 items-center gap-2 md:flex">
            <h1 className="truncate text-lg font-semibold">Policy Contract</h1>
            <Star className="text-slate-300" size={17} />
            <div className="ml-3 flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm">
              <GitBranch size={15} className="text-slate-500" />
              <span>Branch: draft</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-slate-600">
          {[
            ["Search", Search],
            ["Notifications", Bell],
            ["Collaborators", Users],
            ["Permissions", ShieldCheck],
          ].map(([label, Icon]) => (
            <button
              aria-label={label as string}
              className="hidden size-9 place-items-center rounded-md border border-transparent hover:border-slate-200 hover:bg-slate-50 sm:grid"
              key={label as string}
              title={label as string}
              type="button"
            >
              <Icon size={17} />
            </button>
          ))}
          <div className="grid size-9 place-items-center rounded-full bg-slate-100 text-sm font-medium text-slate-700">
            AB
          </div>
        </div>
      </header>

      <main className="grid min-h-0 grid-rows-[minmax(0,1fr)_280px] overflow-hidden lg:grid-cols-[288px_minmax(420px,1fr)_minmax(420px,0.92fr)] lg:grid-rows-none">
        <DocumentOutline />
        <MarkdownEditor documentId={documentId} />
        <aside className="grid min-h-0 grid-rows-[minmax(0,1fr)] border-t border-[#dde3ea] bg-white lg:grid-rows-[minmax(360px,1fr)_260px] lg:border-l lg:border-t-0">
          <OfficePreview documentId={documentId} />
          <div className="hidden min-h-0 grid-cols-1 overflow-auto border-t border-[#dde3ea] lg:grid lg:grid-cols-3">
            <AgentPanel />
            <ReviewPanel />
            <ImportComparePanel />
          </div>
        </aside>
      </main>

      <StatusBar />
    </div>
  );
}
