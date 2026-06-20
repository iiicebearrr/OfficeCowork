import { AppShell } from "@/components/app-shell";
import { listAuditEvents } from "@/src/lib/admin/audit-service";
import { formatTimestamp } from "@/src/lib/ui/date-format";

export const dynamic = "force-dynamic";

export default async function AuditLogPage() {
  const events = await listAuditEvents({ limit: 100 });

  return (
    <AppShell
      description="Review document, permission, Agent, merge, tag, directory, and user-management activity from PostgreSQL."
      title="Audit Log"
    >
      <div className="overflow-hidden border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Time</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Actor</th>
              <th className="px-4 py-3 font-medium">Document</th>
              <th className="px-4 py-3 font-medium">Entity</th>
              <th className="px-4 py-3 font-medium">Metadata</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {events.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-slate-500" colSpan={6}>
                  No audit events recorded yet. Create a document, folder, permission grant, review, or tag to populate this view.
                </td>
              </tr>
            ) : events.map((event) => (
              <tr key={event.id}>
                <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                  {formatTimestamp(event.createdAt)}
                </td>
                <td className="px-4 py-4 font-medium text-slate-900">{event.action}</td>
                <td className="px-4 py-4 text-slate-600">
                  {event.userName ?? event.userEmail ?? "-"}
                </td>
                <td className="px-4 py-4 text-slate-600">{event.documentTitle ?? "-"}</td>
                <td className="px-4 py-4 text-slate-600">
                  <div>{event.entityType}</div>
                  <div className="mt-1 font-mono text-xs text-slate-400">{event.entityId}</div>
                </td>
                <td className="max-w-sm px-4 py-4">
                  <pre className="max-h-24 overflow-auto rounded bg-slate-50 p-2 text-xs text-slate-600">
                    {JSON.stringify(event.metadata, null, 2)}
                  </pre>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
