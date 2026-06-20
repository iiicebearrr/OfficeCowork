"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  FilePlus2,
  Folder,
  FolderPlus,
  Inbox,
  Loader2,
} from "lucide-react";
import type { DocumentDirectory } from "@/src/lib/documents/folders";

interface CreateDocumentResponse {
  documentId?: string;
  workbenchUrl?: string;
  error?: string;
}

interface CreateFolderResponse {
  folder?: {
    id: string;
    name: string;
    parentId: string | null;
  };
  error?: string;
}

type FolderSelection = "all" | "unfiled" | string;
type FolderOverride = { folderId: string | null; folderName: string | null };

export function DocumentsClient({ directory }: { directory: DocumentDirectory }) {
  const router = useRouter();
  const [createdFolders, setCreatedFolders] = useState<DocumentDirectory["folders"]>([]);
  const [folderOverrides, setFolderOverrides] = useState<Record<string, FolderOverride>>({});
  const [selectedFolderId, setSelectedFolderId] = useState<FolderSelection>("all");
  const [title, setTitle] = useState("");
  const [markdown, setMarkdown] = useState("# New Document\n\nStart writing here.\n");
  const [folderName, setFolderName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isCreatingDocument, setIsCreatingDocument] = useState(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);

  const directoryState = useMemo(() => {
    const foldersById = new Map(directory.folders.map((folder) => [folder.id, folder]));
    for (const folder of createdFolders) {
      foldersById.set(folder.id, folder);
    }

    const documents = directory.documents.map((document) => {
      const override = folderOverrides[document.id];
      return override
        ? {
          ...document,
          folderId: override.folderId,
          folderName: override.folderName,
        }
        : document;
    });

    const documentCounts = new Map<string, number>();
    for (const document of documents) {
      if (document.folderId) {
        documentCounts.set(document.folderId, (documentCounts.get(document.folderId) ?? 0) + 1);
      }
    }

    return {
      folders: Array.from(foldersById.values())
        .map((folder) => ({
          ...folder,
          documentCount: documentCounts.get(folder.id) ?? 0,
        }))
        .sort((first, second) => first.name.localeCompare(second.name)),
      documents,
    };
  }, [createdFolders, directory, folderOverrides]);

  const visibleDocuments = useMemo(() => directoryState.documents.filter((document) => {
    if (selectedFolderId === "all") {
      return true;
    }

    if (selectedFolderId === "unfiled") {
      return document.folderId === null;
    }

    return document.folderId === selectedFolderId;
  }), [directoryState.documents, selectedFolderId]);

  const currentFolder = directoryState.folders.find((folder) => folder.id === selectedFolderId) ?? null;
  const createFolderParentId = selectedFolderId === "all" || selectedFolderId === "unfiled"
    ? null
    : selectedFolderId;

  async function createFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsCreatingFolder(true);

    try {
      const response = await fetch("/api/document-folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: folderName,
          parentId: createFolderParentId,
        }),
      });
      const payload = await readJson<CreateFolderResponse>(response);

      if (!response.ok) {
        throw new Error(payload.error || `Folder create failed (${response.status})`);
      }

      setFolderName("");
      const createdFolder = payload.folder;
      if (createdFolder) {
        const now = new Date().toISOString();
        setCreatedFolders((current) => [
          ...current.filter((folder) => folder.id !== createdFolder.id),
          {
            id: createdFolder.id,
            name: createdFolder.name,
            parentId: createdFolder.parentId,
            documentCount: 0,
            childCount: 0,
            createdAt: now,
            updatedAt: now,
          },
        ]);
        setSelectedFolderId(createdFolder.id);
      }
      router.refresh();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Folder create failed");
    } finally {
      setIsCreatingFolder(false);
    }
  }

  async function createDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsCreatingDocument(true);

    try {
      const response = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          markdown,
          folderId: currentFolder?.id ?? null,
        }),
      });
      const payload = await readJson<CreateDocumentResponse>(response);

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
      setIsCreatingDocument(false);
    }
  }

  async function moveDocument(documentId: string, folderId: string) {
    setError(null);

    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/folder`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: folderId || null }),
      });
      const payload = await readJson<{ error?: string }>(response);

      if (!response.ok) {
        throw new Error(payload.error || `Move failed (${response.status})`);
      }

      const targetFolderId = folderId || null;
      const targetFolderName = directoryState.folders.find((folder) => folder.id === targetFolderId)?.name ?? null;
      setFolderOverrides((current) => ({
        ...current,
        [documentId]: {
          folderId: targetFolderId,
          folderName: targetFolderName,
        },
      }));
      router.refresh();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Move failed");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)_360px]">
      <aside className="border border-slate-200 bg-white p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Directory</h2>
          <Folder size={16} className="text-slate-500" />
        </div>
        <div className="mt-3 space-y-1">
          <DirectoryButton
            active={selectedFolderId === "all"}
            count={directoryState.documents.length}
            icon={<Inbox size={15} />}
            label="All documents"
            onClick={() => setSelectedFolderId("all")}
          />
          <DirectoryButton
            active={selectedFolderId === "unfiled"}
            count={directoryState.documents.filter((document) => document.folderId === null).length}
            icon={<Folder size={15} />}
            label="Unfiled"
            onClick={() => setSelectedFolderId("unfiled")}
          />
          {directoryState.folders.map((folder) => (
            <DirectoryButton
              active={selectedFolderId === folder.id}
              count={folder.documentCount}
              icon={<Folder size={15} />}
              key={folder.id}
              label={folder.name}
              onClick={() => setSelectedFolderId(folder.id)}
            />
          ))}
        </div>
        <form className="mt-4 border-t border-slate-200 pt-4" onSubmit={createFolder}>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">New folder</span>
            <input
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              onChange={(event) => setFolderName(event.target.value)}
              placeholder="Folder name"
              value={folderName}
            />
          </label>
          <button
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md bg-white px-3 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isCreatingFolder}
            type="submit"
          >
            {isCreatingFolder ? <Loader2 className="animate-spin" size={15} /> : <FolderPlus size={15} />}
            Create folder
          </button>
        </form>
      </aside>

      <section className="min-w-0">
        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-sm font-semibold text-slate-900">
            {currentFolder?.name ?? (selectedFolderId === "unfiled" ? "Unfiled" : "Documents")}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {visibleDocuments.length} document{visibleDocuments.length === 1 ? "" : "s"}
          </p>
        </div>
        {visibleDocuments.length === 0 ? (
          <div className="mt-6 border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
            <FilePlus2 className="mx-auto text-slate-400" size={28} />
            <h3 className="mt-3 text-sm font-semibold text-slate-900">No documents here</h3>
            <p className="mt-2 text-sm text-slate-500">
              Create a document in the selected folder or move one into it.
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-slate-200 border-y border-slate-200 bg-white">
            {visibleDocuments.map((document) => (
              <div
                className="grid gap-3 px-4 py-4 hover:bg-slate-50 sm:grid-cols-[1fr_auto_auto]"
                key={document.id}
              >
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-slate-950">{document.title}</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {document.sectionCount} sections · {document.folderName ?? "Unfiled"} · Branch {document.editableBranch?.name ?? "none"} · Updated {formatDate(document.updatedAt)}
                  </p>
                </div>
                <label className="self-center">
                  <span className="sr-only">Move document</span>
                  <select
                    className="rounded-md border border-slate-300 px-2 py-2 text-sm text-slate-700"
                    onChange={(event) => void moveDocument(document.id, event.target.value)}
                    value={document.folderId ?? ""}
                  >
                    <option value="">Unfiled</option>
                    {directoryState.folders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.name}
                      </option>
                    ))}
                  </select>
                </label>
                <Link
                  className="inline-flex items-center justify-center gap-2 self-center rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  href={`/documents/${encodeURIComponent(document.id)}/workbench`}
                >
                  Open
                  <ArrowRight size={15} />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <FilePlus2 className="text-blue-700" size={18} />
          <h2 className="text-sm font-semibold text-slate-900">Create Document</h2>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Target: {currentFolder?.name ?? "Unfiled"}
        </p>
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
            disabled={isCreatingDocument}
            type="submit"
          >
            {isCreatingDocument ? <Loader2 className="animate-spin" size={15} /> : <FilePlus2 size={15} />}
            {isCreatingDocument ? "Creating..." : "Create and open"}
          </button>
        </form>
      </section>
    </div>
  );
}

function DirectoryButton({
  active,
  count,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  count: number;
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm ${
        active ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-50"
      }`}
      onClick={onClick}
      type="button"
    >
      <span className="flex min-w-0 items-center gap-2">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">{count}</span>
    </button>
  );
}

async function readJson<T>(response: Response): Promise<T> {
  try {
    return await response.json() as T;
  } catch {
    return {} as T;
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
