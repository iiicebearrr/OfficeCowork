export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 px-6 py-16 text-white">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-cyan-300">
          OfficeCowork MVP
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          Version-controlled Office collaboration for Markdown sections.
        </h1>
        <p className="max-w-2xl text-lg leading-8 text-slate-300">
          Import DOCX files, collaborate through section branches, preview Office
          snapshots, and merge reviewed work back into the main document.
        </p>
      </div>
    </main>
  );
}
