export default async function DocumentPermissionsPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const { documentId } = await params;

  return (
    <main className="min-h-screen bg-[#f4f6f8] p-8 text-slate-950">
      <section className="mx-auto max-w-6xl">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-semibold">Document Permissions</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Manage section-level grants for {documentId}.
          </p>
        </div>
        <div className="mt-6 overflow-hidden border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Section</th>
                <th className="px-4 py-3 font-medium">Principal</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Scope</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="px-4 py-4 font-medium">2.1 Term</td>
                <td className="px-4 py-4 text-slate-600">Legal reviewers</td>
                <td className="px-4 py-4 text-slate-600">review</td>
                <td className="px-4 py-4 text-slate-600">section</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
