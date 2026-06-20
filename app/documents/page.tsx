import Link from "next/link";

export default function DocumentsPage() {
  return (
    <main className="min-h-screen bg-[#f4f6f8] p-8 text-slate-950">
      <section className="mx-auto max-w-5xl">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-semibold">Documents</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Work from version-controlled Markdown sections, preview DOCX
            snapshots, and merge reviewed branches back to main.
          </p>
        </div>
        <div className="mt-6 divide-y divide-slate-200 border-y border-slate-200 bg-white">
          <Link
            className="grid gap-2 px-4 py-4 hover:bg-slate-50 sm:grid-cols-[1fr_auto]"
            href="/documents/demo/workbench"
          >
            <div>
              <h2 className="text-sm font-semibold">Policy Contract</h2>
              <p className="mt-1 text-sm text-slate-500">Branch draft, 18 sections, preview v13</p>
            </div>
            <span className="self-center rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white">
              Open workbench
            </span>
          </Link>
        </div>
      </section>
    </main>
  );
}
