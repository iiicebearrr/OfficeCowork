"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type DragEvent, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  ChevronDown,
  Clock3,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GripVertical,
  Hash,
  Inbox,
  Layers3,
  Loader2,
  Search,
  Type,
  X,
} from "lucide-react";

import type { DocumentDirectory } from "@/src/lib/documents/folders";
import { buttonClass, cn, fieldClass, panelClass } from "@/src/lib/ui/classes";
import { formatTimestamp } from "@/src/lib/ui/date-format";
import { getUiCopy, withUiLocale, type UiLocale } from "@/src/lib/ui/i18n";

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

type DirectoryFolder = DocumentDirectory["folders"][number];
type DirectoryDocument = DocumentDirectory["documents"][number];
type TreeSelection =
  | { type: "root"; id: null }
  | { type: "folder"; id: string }
  | { type: "document"; id: string };
type DragPayload = { type: "document" | "folder"; id: string };
type FolderOverride = {
  folderId: string | null;
  folderName: string | null;
  sortOrder: number;
};
type FolderParentOverride = {
  parentId: string | null;
  sortOrder: number;
};

const rootKey = "root";

export function DocumentsClient({
  directory,
  locale,
}: {
  directory: DocumentDirectory;
  locale: UiLocale;
}) {
  const copy = getUiCopy(locale);
  const router = useRouter();
  const [createdFolders, setCreatedFolders] = useState<DocumentDirectory["folders"]>([]);
  const [folderOverrides, setFolderOverrides] = useState<Record<string, FolderOverride>>({});
  const [folderParentOverrides, setFolderParentOverrides] = useState<Record<string, FolderParentOverride>>({});
  const [selection, setSelection] = useState<TreeSelection>(() => (
    directory.documents[0]
      ? { type: "document", id: directory.documents[0].id }
      : { type: "root", id: null }
  ));
  const [mode, setMode] = useState<"preview" | "create">("preview");
  const [searchQuery, setSearchQuery] = useState("");
  const [title, setTitle] = useState("");
  const [markdown, setMarkdown] = useState<string>(copy.documents.initialMarkdown);
  const [documentTargetFolderId, setDocumentTargetFolderId] = useState<string | null>(null);
  const [folderName, setFolderName] = useState("");
  const [folderCreateParentId, setFolderCreateParentId] = useState<string | null>(null);
  const [folderFormOpen, setFolderFormOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCreatingDocument, setIsCreatingDocument] = useState(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [movingNodeKey, setMovingNodeKey] = useState<string | null>(null);
  const [dragging, setDragging] = useState<DragPayload | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

  const directoryState = useMemo(() => {
    const foldersById = new Map(directory.folders.map((folder) => [folder.id, folder]));
    for (const folder of createdFolders) {
      foldersById.set(folder.id, folder);
    }

    const folders = Array.from(foldersById.values()).map((folder) => {
      const override = folderParentOverrides[folder.id];
      return override
        ? {
            ...folder,
            parentId: override.parentId,
            sortOrder: override.sortOrder,
          }
        : folder;
    });

    const documents = directory.documents.map((document) => {
      const override = folderOverrides[document.id];
      return override
        ? {
            ...document,
            folderId: override.folderId,
            folderName: override.folderName,
            sortOrder: override.sortOrder,
          }
        : document;
    });

    const documentCounts = new Map<string, number>();
    for (const document of documents) {
      if (document.folderId) {
        documentCounts.set(document.folderId, (documentCounts.get(document.folderId) ?? 0) + 1);
      }
    }

    const childCounts = new Map<string, number>();
    for (const folder of folders) {
      if (folder.parentId) {
        childCounts.set(folder.parentId, (childCounts.get(folder.parentId) ?? 0) + 1);
      }
    }

    return {
      folders: folders
        .map((folder) => ({
          ...folder,
          documentCount: documentCounts.get(folder.id) ?? 0,
          childCount: childCounts.get(folder.id) ?? 0,
        }))
        .sort(compareFolders),
      documents: documents.sort(compareDocuments),
    };
  }, [createdFolders, directory, folderOverrides, folderParentOverrides]);

  const tree = useMemo(() => {
    const foldersById = new Map(directoryState.folders.map((folder) => [folder.id, folder]));
    const foldersByParentId = new Map<string | null, DirectoryFolder[]>();
    const documentsByFolderId = new Map<string | null, DirectoryDocument[]>();

    for (const folder of directoryState.folders) {
      const siblings = foldersByParentId.get(folder.parentId) ?? [];
      siblings.push(folder);
      foldersByParentId.set(folder.parentId, siblings);
    }

    for (const document of directoryState.documents) {
      const siblings = documentsByFolderId.get(document.folderId) ?? [];
      siblings.push(document);
      documentsByFolderId.set(document.folderId, siblings);
    }

    for (const folders of foldersByParentId.values()) {
      folders.sort(compareFolders);
    }

    for (const documents of documentsByFolderId.values()) {
      documents.sort(compareDocuments);
    }

    return {
      documentsByFolderId,
      foldersById,
      foldersByParentId,
    };
  }, [directoryState.documents, directoryState.folders]);

  const searchState = useMemo(() => {
    const query = normalizeSearch(searchQuery);
    if (!query) {
      return {
        active: false,
        documentIds: null,
        folderIds: null,
        hasResults: true,
      } as const;
    }

    const folderIds = new Set<string>();
    const documentIds = new Set<string>();

    const addAncestors = (folderId: string | null) => {
      let currentFolderId = folderId;
      while (currentFolderId) {
        folderIds.add(currentFolderId);
        currentFolderId = tree.foldersById.get(currentFolderId)?.parentId ?? null;
      }
    };

    const addDescendants = (folderId: string) => {
      for (const child of tree.foldersByParentId.get(folderId) ?? []) {
        folderIds.add(child.id);
        addDescendants(child.id);
      }
      for (const document of tree.documentsByFolderId.get(folderId) ?? []) {
        documentIds.add(document.id);
      }
    };

    for (const folder of directoryState.folders) {
      if (normalizeSearch(folder.name).includes(query)) {
        folderIds.add(folder.id);
        addAncestors(folder.parentId);
        addDescendants(folder.id);
      }
    }

    for (const document of directoryState.documents) {
      const haystack = normalizeSearch(`${document.title} ${document.folderName ?? ""}`);
      if (haystack.includes(query)) {
        documentIds.add(document.id);
        addAncestors(document.folderId);
      }
    }

    return {
      active: true,
      documentIds,
      folderIds,
      hasResults: folderIds.size > 0 || documentIds.size > 0,
    } as const;
  }, [directoryState.documents, directoryState.folders, searchQuery, tree.documentsByFolderId, tree.foldersById, tree.foldersByParentId]);

  const selectedDocument = selection.type === "document"
    ? directoryState.documents.find((document) => document.id === selection.id) ?? null
    : null;
  const selectedFolder = selection.type === "folder"
    ? tree.foldersById.get(selection.id) ?? null
    : null;
  const previewDropFolderId = selectedFolder?.id ?? null;
  const documentTargetFolder = documentTargetFolderId ? tree.foldersById.get(documentTargetFolderId) ?? null : null;
  const folderCreateParent = folderCreateParentId ? tree.foldersById.get(folderCreateParentId) ?? null : null;
  const rootDocuments = tree.documentsByFolderId.get(null) ?? [];
  const rootFolders = tree.foldersByParentId.get(null) ?? [];

  function startDrag(event: DragEvent<HTMLElement>, payload: DragPayload) {
    event.dataTransfer.setData("application/x-officecowork-node", JSON.stringify(payload));
    event.dataTransfer.effectAllowed = "move";
    setDragging(payload);
  }

  function endDrag() {
    setDragging(null);
    setDropTargetKey(null);
  }

  function allowDrop(event: DragEvent<HTMLElement>, targetFolderId: string | null) {
    const payload = dragging ?? readDragPayload(event);
    if (!payload || !canDrop(payload, targetFolderId)) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDropTargetKey(targetFolderId ?? rootKey);
  }

  async function dropNode(event: DragEvent<HTMLElement>, targetFolderId: string | null) {
    const payload = dragging ?? readDragPayload(event);
    if (!payload || !canDrop(payload, targetFolderId)) {
      return;
    }

    event.preventDefault();
    setDropTargetKey(null);

    if (payload.type === "document") {
      await moveDocument(payload.id, targetFolderId, nextDocumentSortOrder(targetFolderId));
      return;
    }

    await moveFolder(payload.id, targetFolderId, nextFolderSortOrder(targetFolderId));
  }

  function canDrop(payload: DragPayload, targetFolderId: string | null) {
    if (payload.type === "document") {
      const document = directoryState.documents.find((candidate) => candidate.id === payload.id);
      return Boolean(document && document.folderId !== targetFolderId);
    }

    const folder = tree.foldersById.get(payload.id);
    if (!folder || folder.parentId === targetFolderId || payload.id === targetFolderId) {
      return false;
    }

    return !targetFolderId || !isFolderDescendant(targetFolderId, payload.id, tree.foldersById);
  }

  function openFolderCreator(parentId: string | null) {
    setFolderCreateParentId(parentId);
    setFolderFormOpen(true);
    setMode("preview");
    setError(null);
    setSelection(parentId ? { type: "folder", id: parentId } : { type: "root", id: null });
  }

  function openDocumentCreator(folderId: string | null) {
    setDocumentTargetFolderId(folderId);
    setMode("create");
    setError(null);
    setSelection(folderId ? { type: "folder", id: folderId } : { type: "root", id: null });
  }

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
          parentId: folderCreateParentId,
        }),
      });
      const payload = await readJson<CreateFolderResponse>(response);

      if (!response.ok) {
        throw new Error(payload.error || `${copy.documents.folderCreateFailed} (${response.status})`);
      }

      setFolderName("");
      setFolderFormOpen(false);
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
            sortOrder: nextFolderSortOrder(createdFolder.parentId),
            createdAt: now,
            updatedAt: now,
          },
        ]);
        setSelection({ type: "folder", id: createdFolder.id });
      }
      router.refresh();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : copy.documents.folderCreateFailed);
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
          folderId: documentTargetFolderId,
        }),
      });
      const payload = await readJson<CreateDocumentResponse>(response);

      if (!response.ok) {
        throw new Error(payload.error || `${copy.documents.createFailed} (${response.status})`);
      }

      if (!payload.workbenchUrl) {
        throw new Error(copy.documents.missingWorkbenchUrl);
      }

      router.push(withUiLocale(payload.workbenchUrl, copy.locale));
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : copy.documents.createFailed);
    } finally {
      setIsCreatingDocument(false);
    }
  }

  async function moveDocument(documentId: string, folderId: string | null, sortOrder: number) {
    setError(null);
    setMovingNodeKey(`document:${documentId}`);

    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/folder`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId, sortOrder }),
      });
      const payload = await readJson<{ error?: string }>(response);

      if (!response.ok) {
        throw new Error(payload.error || `${copy.documents.moveFailed} (${response.status})`);
      }

      const targetFolderName = folderId ? tree.foldersById.get(folderId)?.name ?? null : null;
      setFolderOverrides((current) => ({
        ...current,
        [documentId]: {
          folderId,
          folderName: targetFolderName,
          sortOrder,
        },
      }));
      setSelection({ type: "document", id: documentId });
      router.refresh();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : copy.documents.moveFailed);
    } finally {
      setMovingNodeKey(null);
    }
  }

  async function moveFolder(folderId: string, parentId: string | null, sortOrder: number) {
    setError(null);
    setMovingNodeKey(`folder:${folderId}`);

    try {
      const response = await fetch(`/api/document-folders/${encodeURIComponent(folderId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parentId, sortOrder }),
      });
      const payload = await readJson<{ error?: string }>(response);

      if (!response.ok) {
        throw new Error(payload.error || `${copy.documents.folderMoveFailed} (${response.status})`);
      }

      setFolderParentOverrides((current) => ({
        ...current,
        [folderId]: {
          parentId,
          sortOrder,
        },
      }));
      setSelection({ type: "folder", id: folderId });
      router.refresh();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : copy.documents.folderMoveFailed);
    } finally {
      setMovingNodeKey(null);
    }
  }

  function nextDocumentSortOrder(folderId: string | null) {
    return nextSortOrder(tree.documentsByFolderId.get(folderId) ?? []);
  }

  function nextFolderSortOrder(parentId: string | null) {
    return nextSortOrder(tree.foldersByParentId.get(parentId) ?? []);
  }

  function shouldRenderFolder(folder: DirectoryFolder) {
    return !searchState.active || searchState.folderIds.has(folder.id);
  }

  function shouldRenderDocument(document: DirectoryDocument) {
    return !searchState.active || searchState.documentIds.has(document.id);
  }

  function renderFolder(folder: DirectoryFolder, depth: number) {
    if (!shouldRenderFolder(folder)) {
      return null;
    }

    const childFolders = tree.foldersByParentId.get(folder.id) ?? [];
    const childDocuments = tree.documentsByFolderId.get(folder.id) ?? [];
    const selected = selection.type === "folder" && selection.id === folder.id;
    const dropping = dropTargetKey === folder.id;
    const moving = movingNodeKey === `folder:${folder.id}`;
    const visibleChildFolders = childFolders.filter(shouldRenderFolder);
    const visibleChildDocuments = childDocuments.filter(shouldRenderDocument);
    const hasChildren = visibleChildFolders.length > 0 || visibleChildDocuments.length > 0;

    return (
      <li key={`folder:${folder.id}`}>
        <div
          className={cn(
            "group flex min-h-10 items-center gap-1 rounded-md border border-transparent pr-1 text-sm transition duration-200 ease-out",
            selected ? "border-emerald-500/50 bg-emerald-400/15 text-white shadow-[0_12px_30px_rgba(16,185,129,0.12)]" : "text-slate-300 hover:bg-white/8 hover:text-white",
            dropping ? "border-emerald-300 bg-emerald-400/20" : null,
            moving ? "opacity-60" : null,
          )}
          draggable
          onDragEnd={endDrag}
          onDragOver={(event) => allowDrop(event, folder.id)}
          onDragStart={(event) => startDrag(event, { type: "folder", id: folder.id })}
          onDrop={(event) => void dropNode(event, folder.id)}
          role="treeitem"
          style={{ paddingLeft: `${8 + depth * 18}px` }}
        >
          <button
            aria-label={`${folder.name} ${formatDocumentCount(folder.documentCount, copy)}`}
            className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left"
            onClick={() => {
              setSelection({ type: "folder", id: folder.id });
              setMode("preview");
              setError(null);
            }}
            type="button"
          >
            <GripVertical className="shrink-0 text-slate-500 opacity-0 transition group-hover:opacity-100" size={14} />
            {hasChildren ? <ChevronDown className="shrink-0 text-slate-500" size={14} /> : <span className="w-3.5 shrink-0" />}
            {selected ? <FolderOpen className="shrink-0 text-emerald-200" size={16} /> : <Folder className="shrink-0 text-slate-400" size={16} />}
            <span className="min-w-0 flex-1 truncate font-medium">{folder.name}</span>
            <span className="shrink-0 rounded bg-white/8 px-1.5 py-0.5 text-[11px] text-slate-400">
              {folder.documentCount}
            </span>
          </button>
          <button
            aria-label={`${copy.documents.addDocumentInFolder}: ${folder.name}`}
            className="grid size-7 shrink-0 place-items-center rounded-md text-slate-400 opacity-0 transition duration-200 hover:bg-white/10 hover:text-white group-hover:opacity-100"
            onClick={() => openDocumentCreator(folder.id)}
            type="button"
          >
            <FilePlus2 size={14} />
          </button>
          <button
            aria-label={`${copy.documents.addFolderInFolder}: ${folder.name}`}
            className="grid size-7 shrink-0 place-items-center rounded-md text-slate-400 opacity-0 transition duration-200 hover:bg-white/10 hover:text-white group-hover:opacity-100"
            onClick={() => openFolderCreator(folder.id)}
            type="button"
          >
            <FolderPlus size={14} />
          </button>
        </div>
        {hasChildren ? (
          <ol className="mt-1 space-y-1" role="group">
            {visibleChildFolders.map((child) => renderFolder(child, depth + 1))}
            {visibleChildDocuments.map((document) => renderDocument(document, depth + 1))}
          </ol>
        ) : null}
      </li>
    );
  }

  function renderDocument(document: DirectoryDocument, depth: number) {
    if (!shouldRenderDocument(document)) {
      return null;
    }

    const selected = selection.type === "document" && selection.id === document.id;
    const moving = movingNodeKey === `document:${document.id}`;

    return (
      <li key={`document:${document.id}`}>
        <div
          className={cn(
            "group flex min-h-10 items-center gap-1 rounded-md border border-transparent pr-2 text-sm transition duration-200 ease-out",
            selected ? "border-white/20 bg-white text-slate-950 shadow-[0_12px_28px_rgba(0,0,0,0.18)]" : "text-slate-300 hover:bg-white/8 hover:text-white",
            moving ? "opacity-60" : null,
          )}
          draggable
          onDragEnd={endDrag}
          onDragStart={(event) => startDrag(event, { type: "document", id: document.id })}
          role="treeitem"
          style={{ paddingLeft: `${28 + depth * 18}px` }}
        >
          <button
            aria-label={document.title}
            className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left"
            onClick={() => {
              setSelection({ type: "document", id: document.id });
              setMode("preview");
              setError(null);
            }}
            type="button"
          >
            <GripVertical className={cn("shrink-0 opacity-0 transition group-hover:opacity-100", selected ? "text-slate-400" : "text-slate-500")} size={14} />
            <FileText className={cn("shrink-0", selected ? "text-slate-700" : "text-slate-400")} size={15} />
            <span className="min-w-0 flex-1 truncate font-medium">{document.title}</span>
          </button>
        </div>
      </li>
    );
  }

  return (
    <div className="grid min-h-[calc(100dvh-178px)] w-full gap-4 xl:grid-cols-[minmax(360px,0.34fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(430px,0.32fr)_minmax(0,1fr)]">
      <aside className="flex min-h-[calc(100dvh-178px)] flex-col overflow-hidden rounded-lg border border-slate-900/70 bg-[#111614] text-slate-100 shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="border-b border-white/10 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white">{copy.documents.fileTree}</h2>
              <p className="mt-1 text-xs text-slate-400">
                {formatDocumentCount(directoryState.documents.length, copy)} · {formatFolderCount(directoryState.folders.length, copy)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                aria-label={copy.documents.addFolderRoot}
                className="grid size-9 place-items-center rounded-md border border-white/10 bg-white/5 text-slate-200 transition duration-200 hover:border-emerald-300/60 hover:bg-emerald-400/15 hover:text-white active:translate-y-px active:scale-[0.98]"
                onClick={() => openFolderCreator(null)}
                type="button"
              >
                <FolderPlus size={16} />
              </button>
              <button
                aria-label={copy.documents.addDocument}
                className="grid size-9 place-items-center rounded-md bg-emerald-500 text-slate-950 shadow-[0_10px_24px_rgba(16,185,129,0.22)] transition duration-200 hover:bg-emerald-300 active:translate-y-px active:scale-[0.98]"
                onClick={() => openDocumentCreator(selection.type === "folder" ? selection.id : selectedDocument?.folderId ?? null)}
                type="button"
              >
                <FilePlus2 size={16} />
              </button>
            </div>
          </div>
          <label className="relative mt-4 block">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
            <input
              className="h-10 w-full rounded-md border border-white/10 bg-black/20 py-2 pl-9 pr-9 text-sm text-white outline-none transition duration-200 placeholder:text-slate-500 hover:border-white/20 focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/15"
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={copy.documents.searchFiles}
              value={searchQuery}
            />
            {searchQuery ? (
              <button
                aria-label={copy.documents.clearSearch}
                className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded text-slate-400 transition hover:bg-white/10 hover:text-white"
                onClick={() => setSearchQuery("")}
                type="button"
              >
                <X size={14} />
              </button>
            ) : null}
          </label>
        </div>

        {folderFormOpen ? (
          <form className="border-b border-white/10 bg-white/[0.03] p-4" onSubmit={createFolder}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold text-slate-200">
                {copy.documents.createIn}: {folderCreateParent?.name ?? copy.documents.root}
              </p>
              <button
                aria-label={copy.documents.clearSearch}
                className="grid size-7 place-items-center rounded-md text-slate-400 transition hover:bg-white/10 hover:text-white"
                onClick={() => setFolderFormOpen(false)}
                type="button"
              >
                <X size={14} />
              </button>
            </div>
            <label className="mt-3 block">
              <span className="sr-only">{copy.documents.folderName}</span>
              <input
                className="h-10 w-full rounded-md border border-white/10 bg-black/20 px-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/15"
                onChange={(event) => setFolderName(event.target.value)}
                placeholder={copy.documents.folderName}
                required
                value={folderName}
              />
            </label>
            <button
              aria-busy={isCreatingFolder}
              className={buttonClass("accent", "sm", "mt-3 w-full")}
              disabled={isCreatingFolder || folderName.trim().length === 0}
              type="submit"
            >
              {isCreatingFolder ? <Loader2 className="animate-spin" size={15} /> : <FolderPlus size={15} />}
              {isCreatingFolder ? copy.documents.creatingFolder : copy.documents.createFolder}
            </button>
          </form>
        ) : null}

        <div className="min-h-0 flex-1 overflow-auto p-3">
          <div
            className={cn(
              "mb-2 rounded-md border border-dashed border-white/10 bg-white/[0.03] p-2 transition duration-200",
              dropTargetKey === rootKey ? "border-emerald-300 bg-emerald-400/15" : null,
            )}
            onDragOver={(event) => allowDrop(event, null)}
            onDrop={(event) => void dropNode(event, null)}
          >
            <button
              aria-label={copy.documents.root}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-semibold transition duration-200 active:translate-y-px active:scale-[0.99]",
                selection.type === "root" ? "bg-white text-slate-950" : "text-slate-300 hover:bg-white/8 hover:text-white",
              )}
              onClick={() => {
                setSelection({ type: "root", id: null });
                setMode("preview");
              }}
              type="button"
            >
              <Inbox size={16} />
              <span className="min-w-0 flex-1 truncate">{copy.documents.root}</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-slate-400">
                {rootDocuments.length}
              </span>
            </button>
          </div>

          {searchState.active && !searchState.hasResults ? (
            <div className="rounded-md border border-white/10 px-4 py-8 text-center text-sm text-slate-400">
              {copy.documents.noSearchResults}
            </div>
          ) : (
            <ol className="space-y-1" role="tree">
              {rootFolders.map((folder) => renderFolder(folder, 0))}
              {rootDocuments.filter(shouldRenderDocument).map((document) => renderDocument(document, 0))}
            </ol>
          )}
        </div>

        <div className="border-t border-white/10 p-3 text-xs text-slate-500">
          {copy.documents.dragToMove}
        </div>
      </aside>

      <section
        className={cn(panelClass, "min-h-[calc(100dvh-178px)] overflow-hidden bg-white")}
        onDragOver={(event) => allowDrop(event, previewDropFolderId)}
        onDrop={(event) => void dropNode(event, previewDropFolderId)}
      >
        {mode === "create" ? (
          <div className="flex min-h-full flex-col">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">{copy.documents.createMode}</p>
                <h2 className="mt-1 text-xl font-semibold text-slate-950">{copy.documents.createTitle}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {copy.documents.createIn}: {documentTargetFolder?.name ?? copy.documents.root}
                </p>
              </div>
              <button
                className={buttonClass("secondary", "sm")}
                onClick={() => setMode("preview")}
                type="button"
              >
                {copy.documents.previewMode}
              </button>
            </div>
            <form className="grid flex-1 gap-5 p-5 lg:grid-cols-[minmax(340px,0.38fr)_minmax(0,1fr)]" onSubmit={createDocument}>
              <div className="space-y-4">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">{copy.documents.title}</span>
                  <input
                    className={cn(fieldClass, "mt-1")}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={copy.documents.titlePlaceholder}
                    required
                    value={title}
                  />
                </label>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-slate-500">{copy.documents.target}</p>
                  <p className="mt-1 text-sm font-semibold text-slate-950">{documentTargetFolder?.name ?? copy.documents.root}</p>
                </div>
                {error ? (
                  <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {error}
                  </p>
                ) : null}
                <button
                  aria-busy={isCreatingDocument}
                  className={buttonClass("primary", "md", "w-full")}
                  disabled={isCreatingDocument || title.trim().length === 0 || markdown.trim().length === 0}
                  type="submit"
                >
                  {isCreatingDocument ? <Loader2 className="animate-spin" size={15} /> : <FilePlus2 size={15} />}
                  {isCreatingDocument ? copy.documents.creatingDocument : copy.documents.createAndOpen}
                </button>
              </div>
              <label className="flex min-h-[520px] flex-col">
                <span className="text-xs font-semibold text-slate-600">{copy.documents.initialMarkdownLabel}</span>
                <textarea
                  className={cn(fieldClass, "mt-1 min-h-0 flex-1 resize-none font-mono leading-6")}
                  onChange={(event) => setMarkdown(event.target.value)}
                  required
                  value={markdown}
                />
              </label>
            </form>
          </div>
        ) : selectedDocument ? (
          <DocumentPreview
            copy={copy}
            document={selectedDocument}
            error={error}
            locale={copy.locale}
            onAddDocument={() => openDocumentCreator(selectedDocument.folderId)}
          />
        ) : (
          <FolderPreview
            copy={copy}
            documentCount={selection.type === "folder" ? selectedFolder?.documentCount ?? 0 : rootDocuments.length}
            error={error}
            folderName={selectedFolder?.name ?? copy.documents.root}
            isDropTarget={dropTargetKey === (selectedFolder?.id ?? rootKey)}
            onAddDocument={() => openDocumentCreator(selectedFolder?.id ?? null)}
            onAddFolder={() => openFolderCreator(selectedFolder?.id ?? null)}
          />
        )}
      </section>
    </div>
  );
}

function DocumentPreview({
  copy,
  document,
  error,
  locale,
  onAddDocument,
}: {
  copy: ReturnType<typeof getUiCopy>;
  document: DirectoryDocument;
  error: string | null;
  locale: UiLocale;
  onAddDocument: () => void;
}) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">{copy.documents.preview}</p>
          <h2 className="mt-2 max-w-5xl truncate text-2xl font-semibold text-slate-950">{document.title}</h2>
          <p className="mt-2 text-sm text-slate-500">
            {document.folderName ?? copy.documents.root} · {copy.documents.updated} {formatTimestamp(document.updatedAt)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button className={buttonClass("secondary", "sm")} onClick={onAddDocument} type="button">
            <FilePlus2 size={15} />
            {copy.documents.addDocument}
          </button>
          <Link
            className={buttonClass("primary", "sm")}
            href={withUiLocale(`/documents/${encodeURIComponent(document.id)}/workbench`, locale)}
          >
            {copy.documents.openWorkbench}
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>

      <div className="grid flex-1 gap-5 p-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <div className="grid grid-flow-dense gap-3 sm:grid-cols-2">
            <MetricTile
              icon={<GitBranch size={18} />}
              label={copy.documents.branch}
              value={document.editableBranch?.name ?? copy.documents.none}
            />
            <MetricTile
              icon={<Type size={18} />}
              label={copy.documents.wordCount}
              value={formatNumber(document.wordCount, locale)}
            />
            <MetricTile
              icon={<Layers3 size={18} />}
              label={copy.documents.sections}
              value={formatNumber(document.sectionCount, locale)}
            />
            <MetricTile
              icon={<Clock3 size={18} />}
              label={copy.documents.updated}
              value={formatTimestamp(document.updatedAt)}
            />
          </div>

          <div className="mt-5 min-h-[430px] rounded-lg border border-slate-200 bg-[#f8faf7] p-6 shadow-inner">
            <div className="mx-auto max-w-3xl rounded-sm border border-slate-200 bg-white px-8 py-10 shadow-[0_18px_40px_rgba(15,23,42,0.08)]">
              <div className="mb-8 flex items-center justify-between border-b border-slate-200 pb-4">
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">DOCX</span>
                <span className="text-xs text-slate-400">{document.id}</span>
              </div>
              <h3 className="text-3xl font-semibold leading-tight text-slate-950">{document.title}</h3>
              <div className="mt-8 space-y-3">
                {Array.from({ length: Math.max(3, Math.min(7, document.sectionCount || 3)) }).map((_, index) => (
                  <div
                    className={cn(
                      "h-3 rounded-full bg-slate-200",
                      index % 3 === 0 ? "w-11/12" : index % 3 === 1 ? "w-8/12" : "w-10/12",
                    )}
                    key={index}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <aside className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <h3 className="text-sm font-semibold text-slate-950">{copy.documents.documentInfo}</h3>
          <dl className="mt-4 space-y-4 text-sm">
            <InfoRow label={copy.documents.branch} value={document.editableBranch?.name ?? copy.documents.none} />
            <InfoRow label={copy.documents.wordCount} value={formatNumber(document.wordCount, locale)} />
            <InfoRow label={copy.documents.sections} value={formatNumber(document.sectionCount, locale)} />
            <InfoRow label={copy.documents.created} value={formatTimestamp(document.createdAt)} />
            <InfoRow label={copy.documents.updated} value={formatTimestamp(document.updatedAt)} />
          </dl>
          {error ? (
            <p className="mt-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function FolderPreview({
  copy,
  documentCount,
  error,
  folderName,
  isDropTarget,
  onAddDocument,
  onAddFolder,
}: {
  copy: ReturnType<typeof getUiCopy>;
  documentCount: number;
  error: string | null;
  folderName: string;
  isDropTarget: boolean;
  onAddDocument: () => void;
  onAddFolder: () => void;
}) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">{copy.documents.folderPreview}</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-950">{folderName}</h2>
          <p className="mt-2 text-sm text-slate-500">{formatDocumentCount(documentCount, copy)}</p>
        </div>
        <div className="flex items-center gap-2">
          <button className={buttonClass("secondary", "sm")} onClick={onAddFolder} type="button">
            <FolderPlus size={15} />
            {copy.documents.addFolder}
          </button>
          <button className={buttonClass("primary", "sm")} onClick={onAddDocument} type="button">
            <FilePlus2 size={15} />
            {copy.documents.addDocument}
          </button>
        </div>
      </div>
      <div className="grid flex-1 place-items-center p-5">
        <div
          className={cn(
            "flex min-h-[430px] w-full items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-center transition duration-200",
            isDropTarget ? "border-emerald-500 bg-emerald-50 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.35)]" : null,
          )}
        >
          <div className="max-w-md px-6">
            <FolderOpen className="mx-auto text-emerald-700" size={34} />
            <h3 className="mt-4 text-lg font-semibold text-slate-950">
              {isDropTarget ? copy.documents.dropHere : copy.documents.selectFromTree}
            </h3>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {copy.documents.folderPreviewBody}
            </p>
            {error ? (
              <p className="mt-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricTile({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_34px_rgba(15,23,42,0.08)]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-slate-400">{icon}</span>
        <Hash className="text-slate-200" size={15} />
      </div>
      <p className="mt-4 text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-1 truncate text-lg font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-slate-200 pb-3 last:border-b-0 last:pb-0">
      <dt className="text-xs font-semibold text-slate-500">{label}</dt>
      <dd className="mt-1 break-words font-medium text-slate-950">{value}</dd>
    </div>
  );
}

function compareFolders(first: DirectoryFolder, second: DirectoryFolder) {
  return first.sortOrder - second.sortOrder || compareDirectoryText(first.name, second.name) || first.id.localeCompare(second.id);
}

function compareDocuments(first: DirectoryDocument, second: DirectoryDocument) {
  return first.sortOrder - second.sortOrder || compareDirectoryText(first.title, second.title) || first.id.localeCompare(second.id);
}

function compareDirectoryText(first: string, second: string) {
  return first.localeCompare(second, "en-US", { numeric: true, sensitivity: "base" })
    || first.localeCompare(second, "en-US", { numeric: true, sensitivity: "variant" });
}

function nextSortOrder(items: Array<{ sortOrder: number }>) {
  return items.reduce((max, item) => Math.max(max, item.sortOrder), 0) + 1000;
}

function normalizeSearch(value: string) {
  return value.trim().toLowerCase();
}

function isFolderDescendant(
  candidateFolderId: string,
  ancestorFolderId: string,
  foldersById: Map<string, DirectoryFolder>,
) {
  let currentFolderId: string | null | undefined = candidateFolderId;
  while (currentFolderId) {
    if (currentFolderId === ancestorFolderId) {
      return true;
    }

    currentFolderId = foldersById.get(currentFolderId)?.parentId ?? null;
  }

  return false;
}

function readDragPayload(event: DragEvent<HTMLElement>) {
  try {
    const raw = event.dataTransfer.getData("application/x-officecowork-node");
    if (!raw) {
      return null;
    }

    const payload = JSON.parse(raw) as DragPayload;
    return (payload.type === "document" || payload.type === "folder") && typeof payload.id === "string"
      ? payload
      : null;
  } catch {
    return null;
  }
}

function formatDocumentCount(count: number, copy: ReturnType<typeof getUiCopy>) {
  if (copy.locale === "en") {
    return `${count} ${copy.documents.documentCountUnit}${count === 1 ? "" : "s"}`;
  }

  return `${count} ${copy.documents.documentCountUnit}`;
}

function formatFolderCount(count: number, copy: ReturnType<typeof getUiCopy>) {
  if (copy.locale === "en") {
    return `${count} ${copy.documents.folderCountUnit}${count === 1 ? "" : "s"}`;
  }

  return `${count} ${copy.documents.folderCountUnit}`;
}

function formatNumber(value: number, locale: UiLocale) {
  return new Intl.NumberFormat(locale === "en" ? "en-US" : "zh-CN").format(value);
}

async function readJson<T>(response: Response): Promise<T> {
  try {
    return await response.json() as T;
  } catch {
    return {} as T;
  }
}
