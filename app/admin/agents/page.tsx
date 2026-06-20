import { getDevUserId } from "@/src/lib/auth/dev-session";

export default async function AgentsAdminPage() {
  const userId = await getDevUserId();

  return (
    <main className="min-h-screen bg-[#f4f6f8] p-8 text-slate-950">
      <section className="mx-auto max-w-6xl">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-semibold">Agent Providers</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Configure providers, models, prompts, and section patch permissions.
          </p>
          <p className="mt-3 text-xs text-slate-500">Admin context: {userId}</p>
        </div>
        <div className="mt-6 overflow-hidden border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Provider</th>
                <th className="px-4 py-3 font-medium">Model</th>
                <th className="px-4 py-3 font-medium">Scope</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="px-4 py-4 font-medium">Policy Assistant</td>
                <td className="px-4 py-4 text-slate-600">mock-section-diff</td>
                <td className="px-4 py-4 text-slate-600">Section edit suggestions</td>
                <td className="px-4 py-4 text-emerald-700">Enabled</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
