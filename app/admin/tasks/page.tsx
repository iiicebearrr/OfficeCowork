export default function TaskQueuePage() {
  return (
    <main className="min-h-screen bg-[#f4f6f8] p-8 text-slate-950">
      <section className="mx-auto max-w-6xl">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-semibold">Task Queue</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Inspect import, preview, merge, Agent, and comparison jobs.
          </p>
        </div>
        <div className="mt-6 divide-y divide-slate-200 border-y border-slate-200 bg-white">
          {[
            ["preview_build", "queued", "Policy Contract"],
            ["git_merge", "succeeded", "Review review_1"],
            ["docx_compare", "running", "Import import_7"],
          ].map(([type, status, payload]) => (
            <div className="grid gap-2 px-4 py-4 text-sm sm:grid-cols-[180px_120px_1fr]" key={`${type}-${payload}`}>
              <span className="font-medium">{type}</span>
              <span className="text-slate-600">{status}</span>
              <span className="text-slate-500">{payload}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
