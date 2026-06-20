import { DocumentsClient } from "@/components/documents/documents-client";
import { listDocuments } from "@/src/lib/documents/service";

export const dynamic = "force-dynamic";

export default async function DocumentsPage() {
  const documents = await listDocuments();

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
        <div className="mt-6">
          <DocumentsClient documents={documents} />
        </div>
      </section>
    </main>
  );
}
