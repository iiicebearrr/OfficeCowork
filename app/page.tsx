import Link from "next/link";
import { ArrowRight, FileText, GitBranch, ShieldCheck } from "lucide-react";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#f4f6f8] text-slate-950">
      <section className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
        <header className="flex items-center justify-between border-b border-slate-200 pb-5">
          <div className="flex items-center gap-2">
            <div className="grid size-8 place-items-center rounded-md bg-blue-600 text-sm font-semibold text-white">
              OC
            </div>
            <span className="text-lg font-semibold text-blue-700">OfficeCowork</span>
          </div>
          <Link
            className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            href="/documents/demo/workbench"
          >
            Open demo workbench
            <ArrowRight size={16} />
          </Link>
        </header>
        <div className="grid flex-1 items-center gap-10 py-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h1 className="max-w-2xl text-4xl font-semibold leading-tight sm:text-5xl">
              Version-controlled Office collaboration for Markdown sections.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600">
              Import DOCX files, edit section Markdown with autosave, preview
              OnlyOffice snapshots, and merge reviewed branches back to main.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                className="inline-flex items-center gap-2 rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                href="/documents"
              >
                Browse documents
                <FileText size={16} />
              </Link>
              <Link
                className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                href="/admin/tasks"
              >
                Task queue
              </Link>
            </div>
          </div>
          <div className="border border-slate-200 bg-white shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <div className="text-sm font-semibold">Policy Contract</div>
                <div className="mt-1 text-xs text-slate-500">18 sections, preview v13</div>
              </div>
              <span className="flex items-center gap-2 rounded-md bg-blue-50 px-3 py-1.5 text-sm text-blue-700">
                <GitBranch size={15} />
                draft
              </span>
            </div>
            <div className="grid divide-y divide-slate-200">
              {[
                ["Markdown sections", "Autosave to a work branch before preview builds."],
                ["Review workflow", "Open reviews use persisted branch context and merge jobs."],
                ["Section permissions", "Access can be scoped down to individual Markdown blocks."],
              ].map(([title, body], index) => (
                <div className="grid gap-3 px-5 py-5 sm:grid-cols-[40px_1fr]" key={title}>
                  <div className="grid size-10 place-items-center rounded-md bg-slate-100 text-slate-600">
                    {index === 2 ? <ShieldCheck size={18} /> : <FileText size={18} />}
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold">{title}</h2>
                    <p className="mt-1 text-sm leading-6 text-slate-600">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
