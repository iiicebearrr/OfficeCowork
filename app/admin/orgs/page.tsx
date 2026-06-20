export default function OrganizationsAdminPage() {
  return (
    <main className="min-h-screen bg-[#f4f6f8] p-8 text-slate-950">
      <section className="mx-auto max-w-6xl">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-semibold">Organizations</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Manage organizations, teams, and users for document collaboration.
          </p>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ["Organizations", "1 active workspace"],
            ["Teams", "Legal, Finance, Operations"],
            ["Users", "12 invited members"],
          ].map(([title, value]) => (
            <section className="border border-slate-200 bg-white p-5" key={title}>
              <h2 className="text-sm font-semibold">{title}</h2>
              <p className="mt-2 text-sm text-slate-600">{value}</p>
            </section>
          ))}
        </div>
      </section>
    </main>
  );
}
