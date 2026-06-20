import { listRecentJobs } from "@/src/lib/jobs/queue";

export const dynamic = "force-dynamic";

export default async function TaskQueuePage() {
  const jobs = await listRecentJobs();

  return (
    <main className="min-h-screen bg-[#f4f6f8] p-8 text-slate-950">
      <section className="mx-auto max-w-6xl">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-semibold">Task Queue</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Inspect import, preview, merge, comparison, checkpoint, and tag automation jobs.
          </p>
        </div>
        <div className="mt-6 overflow-hidden border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Job</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Document</th>
                <th className="px-4 py-3 font-medium">Attempts</th>
                <th className="px-4 py-3 font-medium">Payload</th>
                <th className="px-4 py-3 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {jobs.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-slate-500" colSpan={6}>
                    No jobs queued. Create a document, save a checkpoint, request review, or upload a DOCX to enqueue work.
                  </td>
                </tr>
              ) : jobs.map((job) => (
                <tr key={job.id}>
                  <td className="px-4 py-4">
                    <div className="font-medium">{job.type}</div>
                    <div className="mt-1 font-mono text-xs text-slate-500">{job.id}</div>
                  </td>
                  <td className="px-4 py-4">
                    <span className={`rounded-md px-2 py-1 text-xs font-medium ${statusClass(job.status)}`}>
                      {job.status}
                    </span>
                    {job.error ? <div className="mt-2 max-w-xs text-xs text-rose-700">{job.error}</div> : null}
                  </td>
                  <td className="px-4 py-4 text-slate-600">{job.documentTitle ?? "-"}</td>
                  <td className="px-4 py-4 text-slate-600">{job.attempts}</td>
                  <td className="max-w-md px-4 py-4">
                    <pre className="max-h-24 overflow-auto rounded bg-slate-50 p-2 text-xs text-slate-600">
                      {JSON.stringify(job.payload, null, 2)}
                    </pre>
                  </td>
                  <td className="px-4 py-4 text-slate-600">{formatDate(job.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

function statusClass(status: string) {
  if (status === "succeeded") {
    return "bg-emerald-50 text-emerald-700";
  }

  if (status === "failed") {
    return "bg-rose-50 text-rose-700";
  }

  if (status === "running") {
    return "bg-blue-50 text-blue-700";
  }

  return "bg-slate-100 text-slate-700";
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
