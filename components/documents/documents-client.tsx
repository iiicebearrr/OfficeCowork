"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, FilePlus2, Loader2 } from "lucide-react";
import type { DocumentListItem } from "@/src/lib/documents/service";

interface CreateDocumentResponse {
  documentId?: string;
  workbenchUrl?: string;
  error?: string;
}

export function DocumentsClient({ documents }: { documents: DocumentListItem[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [markdown, setMarkdown] = useState("# New Document\n\nStart writing here.\n");
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  async function createDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsCreating(true);

    try {
      const response = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, markdown }),
      });
      const payload = await readCreateDocumentResponse(response);

      if (!response.ok) {
        throw new Error(payload.error || `Create failed (${response.status})`);
      }

      if (!payload.workbenchUrl) {
        throw new Error("Create response did not include a workbench URL");
      }

      router.push(payload.workbenchUrl);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Create failed");
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className="min-w-0">
        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-sm font-semibold text-slate-900">Documents</h2>
          <p className="mt-1 text-sm text-slate-500">
            Open a version-controlled document workspace.
          </p>
        </div>
        {documents.length === 0 ? (
          <div className="mt-6 border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
            <FilePlus2 className="mx-auto text-slate-400" size={28} />
            <h3 className="mt-3 text-sm font-semibold text-slate-900">No documents yet</h3>
            <p className="mt-2 text-sm text-slate-500">
              Create the first document from Markdown to start editing real sections.
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-slate-200 border-y border-slate-200 bg-white">
            {documents.map((document) => (
              <Link
                className="grid gap-3 px-4 py-4 hover:bg-slate-50 sm:grid-cols-[1fr_auto]"
                href={`/documents/${encodeURIComponent(document.id)}/workbench`}
                key={document.id}
              >
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-slate-950">{document.title}</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {document.sectionCount} sections · Branch {document.editableBranch?.name ?? "none"} · Updated {formatDate(document.updatedAt)}
                  </p>
                </div>
                <span className="inline-flex items-center gap-2 self-center rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white">
                  Open
                  <ArrowRight size={15} />
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <FilePlus2 className="text-blue-700" size={18} />
          <h2 className="text-sm font-semibold text-slate-900">Create Document</h2>
        </div>
        <form className="mt-4 space-y-4" onSubmit={createDocument}>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Title</span>
            <input
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Master Services Agreement"
              value={title}
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Initial Markdown</span>
            <textarea
              className="mt-1 h-56 w-full resize-none rounded-md border border-slate-300 px-3 py-2 font-mono text-sm leading-6 outline-none focus:border-blue-500"
              onChange={(event) => setMarkdown(event.target.value)}
              value={markdown}
            />
          </label>
          {error ? (
            <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          ) : null}
          <button
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            disabled={isCreating}
            type="submit"
          >
            {isCreating ? <Loader2 className="animate-spin" size={15} /> : <FilePlus2 size={15} />}
            {isCreating ? "Creating..." : "Create and open"}
          </button>
        </form>
      </section>
    </div>
  );
}

async function readCreateDocumentResponse(response: Response): Promise<CreateDocumentResponse> {
  try {
    return await response.json() as CreateDocumentResponse;
  } catch {
    return {};
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
