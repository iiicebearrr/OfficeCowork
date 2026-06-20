export default function AuditLogPage() {
  return (
    <main className="min-h-screen bg-[#f4f6f8] p-8 text-slate-950">
      <section className="mx-auto max-w-6xl">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-semibold">Audit Log</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Review document, permission, Agent, merge, and tag activity.
          </p>
        </div>
        <div className="mt-6 divide-y divide-slate-200 border-y border-slate-200 bg-white">
          {[
            ["--", "No audit events loaded", "Create or edit a document to populate this view"],
          ].map(([time, action, target]) => (
            <div className="grid gap-2 px-4 py-4 text-sm sm:grid-cols-[96px_1fr_1fr]" key={`${time}-${action}`}>
              <span className="text-slate-500">{time}</span>
              <span className="font-medium">{action}</span>
              <span className="text-slate-600">{target}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
