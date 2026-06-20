"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type DragEvent, type FormEvent } from "react";
import {
  ChevronRight,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GripVertical,
  Search,
  Trash2,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { DocumentDirectory } from "@/src/lib/documents/folders";
import { formatTimestamp } from "@/src/lib/ui/date-format";
import { getUiCopy, withUiLocale, type UiLocale } from "@/src/lib/ui/i18n";

type DirectoryFolder = DocumentDirectory["folders"][number];
type DirectoryDocument = DocumentDirectory["documents"][number];
type TreeSelection =
  | { type: "root"; id: null }
  | { type: "folder"; id: string }
  | { type: "document"; id: string };
type DragPayload = { type: "document" | "folder"; id: string };
type PendingMove = {
  payload: DragPayload;
  targetFolderId: string | null;
  sortOrder: number;
  itemName: string;
  targetName: string;
};
type FolderOverride = {
  folderId: string | null;
  folderName: string | null;
  sortOrder: number;
};
type FolderParentOverride = {
  parentId: string | null;
  sortOrder: number;
};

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

interface TrashDocumentResponse {
  document?: {
    id: string;
    deletedAt: string | null;
    trashExpiresAt: string | null;
  };
  error?: string;
}

const rootKey = "root";

export function DocumentManager({
  directory,
  locale,
}: {
  directory: DocumentDirectory;
  locale: UiLocale;
}) {
  const copy = getUiCopy(locale);
  const router = useRouter();
  const [createdFolders, setCreatedFolders] = useState<DirectoryFolder[]>([]);
  const [folderOverrides, setFolderOverrides] = useState<Record<string, FolderOverride>>({});
  const [folderParentOverrides, setFolderParentOverrides] = useState<Record<string, FolderParentOverride>>({});
  const [selection, setSelection] = useState<TreeSelection>(() => (
    directory.documents[0]
      ? { type: "document", id: directory.documents[0].id }
      : { type: "root", id: null }
  ));
  const [searchQuery, setSearchQuery] = useState("");
  const [folderDialogParentId, setFolderDialogParentId] = useState<string | null | undefined>(undefined);
  const [documentDialogFolderId, setDocumentDialogFolderId] = useState<string | null | undefined>(undefined);
  const [folderName, setFolderName] = useState("");
  const [title, setTitle] = useState("");
  const [markdown, setMarkdown] = useState<string>(copy.documents.initialMarkdown);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [isCreatingDocument, setIsCreatingDocument] = useState(false);
  const [movingNodeKey, setMovingNodeKey] = useState<string | null>(null);
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  const [pendingDeleteDocument, setPendingDeleteDocument] = useState<DirectoryDocument | null>(null);
  const [deletedDocumentIds, setDeletedDocumentIds] = useState<string[]>([]);
  const [isDeletingDocument, setIsDeletingDocument] = useState(false);
  const [dragging, setDragging] = useState<DragPayload | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const state = useMemo(() => {
    const deletedDocumentIdSet = new Set(deletedDocumentIds);
    const foldersById = new Map(directory.folders.map((folder) => [folder.id, folder]));
    for (const folder of createdFolders) {
      foldersById.set(folder.id, folder);
    }

    const folders = Array.from(foldersById.values()).map((folder) => {
      const override = folderParentOverrides[folder.id];
      return override
        ? { ...folder, parentId: override.parentId, sortOrder: override.sortOrder }
        : folder;
    });

    const documents = directory.documents.filter((document) => !deletedDocumentIdSet.has(document.id)).map((document) => {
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

    const documentsByFolderId = new Map<string | null, DirectoryDocument[]>();
    const foldersByParentId = new Map<string | null, DirectoryFolder[]>();
    for (const folder of folders) {
      const siblings = foldersByParentId.get(folder.parentId) ?? [];
      siblings.push(folder);
      foldersByParentId.set(folder.parentId, siblings);
    }
    for (const document of documents) {
      const siblings = documentsByFolderId.get(document.folderId) ?? [];
      siblings.push(document);
      documentsByFolderId.set(document.folderId, siblings);
    }
    for (const siblings of foldersByParentId.values()) {
      siblings.sort(compareFolders);
    }
    for (const siblings of documentsByFolderId.values()) {
      siblings.sort(compareDocuments);
    }

    return {
      documents,
      documentsByFolderId,
      folders,
      foldersById,
      foldersByParentId,
    };
  }, [createdFolders, deletedDocumentIds, directory.documents, directory.folders, folderOverrides, folderParentOverrides]);

  const searchState = useMemo(() => buildSearchState(searchQuery, state), [searchQuery, state]);
  const selectedDocument = selection.type === "document"
    ? state.documents.find((document) => document.id === selection.id) ?? null
    : null;
  const selectedFolder = selection.type === "folder" ? state.foldersById.get(selection.id) ?? null : null;
  const folderDialogParent = folderDialogParentId ? state.foldersById.get(folderDialogParentId) ?? null : null;
  const documentDialogFolder = documentDialogFolderId ? state.foldersById.get(documentDialogFolderId) ?? null : null;

  function openFolderDialog(parentId: string | null) {
    setError(null);
    setFolderName("");
    setFolderDialogParentId(parentId);
    setSelection(parentId ? { type: "folder", id: parentId } : { type: "root", id: null });
  }

  function openDocumentDialog(folderId: string | null) {
    setError(null);
    setTitle("");
    setMarkdown(copy.documents.initialMarkdown);
    setDocumentDialogFolderId(folderId);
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
        body: JSON.stringify({ name: folderName, parentId: folderDialogParentId ?? null }),
      });
      const payload = await readJson<CreateFolderResponse>(response);

      if (!response.ok) {
        throw new Error(payload.error || `${copy.documents.folderCreateFailed} (${response.status})`);
      }

      if (payload.folder) {
        const now = new Date().toISOString();
        const sortOrder = nextFolderSortOrder(payload.folder.parentId, state);
        const folder = {
          id: payload.folder.id,
          name: payload.folder.name,
          parentId: payload.folder.parentId,
          documentCount: 0,
          childCount: 0,
          sortOrder,
          createdAt: now,
          updatedAt: now,
        };
        setCreatedFolders((current) => [...current.filter((candidate) => candidate.id !== folder.id), folder]);
        setSelection({ type: "folder", id: folder.id });
      }

      setFolderDialogParentId(undefined);
      router.refresh();
    } catch (caughtError) {
      setError(errorMessage(caughtError, copy.documents.folderCreateFailed));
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
        body: JSON.stringify({ title, markdown, folderId: documentDialogFolderId ?? null }),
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
      setError(errorMessage(caughtError, copy.documents.createFailed));
    } finally {
      setIsCreatingDocument(false);
    }
  }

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
    if (!payload || !canDrop(payload, targetFolderId, state)) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDropTargetKey(targetFolderId ?? rootKey);
  }

  async function dropNode(event: DragEvent<HTMLElement>, targetFolderId: string | null) {
    const payload = dragging ?? readDragPayload(event);
    if (!payload || !canDrop(payload, targetFolderId, state)) {
      return;
    }

    event.preventDefault();
    setDropTargetKey(null);
    if (payload.type === "document") {
      requestMove(payload, targetFolderId, nextDocumentSortOrder(targetFolderId, state));
      return;
    }
    requestMove(payload, targetFolderId, nextFolderSortOrder(targetFolderId, state));
  }

  function requestMove(payload: DragPayload, targetFolderId: string | null, sortOrder: number) {
    const itemName = payload.type === "document"
      ? state.documents.find((document) => document.id === payload.id)?.title
      : state.foldersById.get(payload.id)?.name;

    if (!itemName) {
      return;
    }

    setError(null);
    setPendingMove({
      payload,
      targetFolderId,
      sortOrder,
      itemName,
      targetName: targetFolderId ? state.foldersById.get(targetFolderId)?.name ?? copy.documents.root : copy.documents.root,
    });
  }

  async function confirmPendingMove() {
    if (!pendingMove) {
      return;
    }

    const move = pendingMove;
    setPendingMove(null);
    if (move.payload.type === "document") {
      await moveDocument(move.payload.id, move.targetFolderId, move.sortOrder);
      return;
    }
    await moveFolder(move.payload.id, move.targetFolderId, move.sortOrder);
  }

  async function moveDocument(documentId: string, folderId: string | null, sortOrder: number) {
    setMovingNodeKey(`document:${documentId}`);
    setError(null);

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

      const folderName = folderId ? state.foldersById.get(folderId)?.name ?? null : null;
      setFolderOverrides((current) => ({ ...current, [documentId]: { folderId, folderName, sortOrder } }));
      setSelection({ type: "document", id: documentId });
      router.refresh();
    } catch (caughtError) {
      setError(errorMessage(caughtError, copy.documents.moveFailed));
    } finally {
      setMovingNodeKey(null);
    }
  }

  async function moveFolder(folderId: string, parentId: string | null, sortOrder: number) {
    setMovingNodeKey(`folder:${folderId}`);
    setError(null);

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

      setFolderParentOverrides((current) => ({ ...current, [folderId]: { parentId, sortOrder } }));
      setSelection({ type: "folder", id: folderId });
      router.refresh();
    } catch (caughtError) {
      setError(errorMessage(caughtError, copy.documents.folderMoveFailed));
    } finally {
      setMovingNodeKey(null);
    }
  }

  function requestDeleteDocument(documentId: string) {
    const document = state.documents.find((candidate) => candidate.id === documentId);
    if (!document) {
      return;
    }

    setError(null);
    setPendingDeleteDocument(document);
  }

  async function deleteDocument() {
    if (!pendingDeleteDocument) {
      return;
    }

    const document = pendingDeleteDocument;
    setError(null);
    setIsDeletingDocument(true);

    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(document.id)}`, {
        method: "DELETE",
      });
      const payload = await readJson<TrashDocumentResponse>(response);

      if (!response.ok) {
        throw new Error(payload.error || `${copy.documents.deleteFailed} (${response.status})`);
      }

      setDeletedDocumentIds((current) => (
        current.includes(document.id) ? current : [...current, document.id]
      ));
      setFolderOverrides((current) => {
        const next = { ...current };
        delete next[document.id];
        return next;
      });
      if (selection.type === "document" && selection.id === document.id) {
        setSelection({ type: "root", id: null });
      }
      setPendingDeleteDocument(null);
      router.refresh();
    } catch (caughtError) {
      setError(errorMessage(caughtError, copy.documents.deleteFailed));
    } finally {
      setIsDeletingDocument(false);
    }
  }

  return (
    <div className="grid min-h-[calc(100dvh-9.5rem)] grid-cols-1 gap-4 xl:grid-cols-[minmax(320px,0.34fr)_minmax(0,0.66fr)]">
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <section
            className={cn(
              "flex min-w-0 flex-col rounded-lg border border-border bg-card",
              dropTargetKey === rootKey && "ring-3 ring-ring/50",
            )}
            onDragOver={(event) => allowDrop(event, null)}
            onDrop={(event) => dropNode(event, null)}
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold">{copy.documents.fileTree}</h2>
                <p className="text-xs text-muted-foreground">
                  {state.folders.length} {copy.documents.folderCountUnit} · {state.documents.length} {copy.documents.documentCountUnit}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button aria-label={copy.documents.addFolderRoot} onClick={() => openFolderDialog(null)} size="icon-sm" variant="ghost">
                      <FolderPlus />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{copy.documents.addFolderRoot}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button aria-label={copy.documents.addDocument} onClick={() => openDocumentDialog(null)} size="icon-sm" variant="ghost">
                      <FilePlus2 />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{copy.documents.addDocument}</TooltipContent>
                </Tooltip>
              </div>
            </div>
            <div className="border-b border-border p-3">
              <div className="flex items-center gap-2 rounded-lg border border-input bg-background px-2">
                <Search className="text-muted-foreground" />
                <Input
                  aria-label={copy.documents.searchFiles}
                  className="border-0 px-0 shadow-none focus-visible:ring-0"
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={copy.documents.searchFiles}
                  value={searchQuery}
                />
                {searchQuery ? (
                  <Button aria-label={copy.documents.clearSearch} onClick={() => setSearchQuery("")} size="icon-xs" variant="ghost">
                    <X />
                  </Button>
                ) : null}
              </div>
            </div>
            {error ? (
              <div className="border-b border-border px-4 py-2 text-sm font-medium text-destructive" role="alert">
                {error}
              </div>
            ) : null}
            <ScrollArea className="min-h-0 flex-1 overflow-hidden">
              <div className="flex min-w-0 flex-col gap-1 p-2" role="tree" aria-label={copy.documents.fileTree}>
                {searchState.hasResults ? (
                  <>
                    {(state.foldersByParentId.get(null) ?? []).map((folder) => (
                      <FolderNode
                        key={`folder:${folder.id}`}
                        copy={copy}
                        depth={0}
                        dropTargetKey={dropTargetKey}
                        folder={folder}
                        movingNodeKey={movingNodeKey}
                        onAllowDrop={allowDrop}
                        onDrop={dropNode}
                        onDeleteDocument={requestDeleteDocument}
                        onEndDrag={endDrag}
                        onOpenDocumentDialog={openDocumentDialog}
                        onOpenFolderDialog={openFolderDialog}
                        onSelectDocument={(id) => setSelection({ type: "document", id })}
                        onSelectFolder={(id) => setSelection({ type: "folder", id })}
                        onStartDrag={startDrag}
                        searchState={searchState}
                        selectedDocumentId={selection.type === "document" ? selection.id : null}
                        selectedFolderId={selection.type === "folder" ? selection.id : null}
                        state={state}
                      />
                    ))}
                    {(state.documentsByFolderId.get(null) ?? [])
                      .filter((document) => isDocumentVisible(document.id, searchState))
                      .map((document) => (
                        <DocumentNode
                          copy={copy}
                          depth={0}
                          document={document}
                          key={`document:${document.id}`}
                          moving={movingNodeKey === `document:${document.id}`}
                          onDelete={requestDeleteDocument}
                          onEndDrag={endDrag}
                          onOpenDocumentDialog={openDocumentDialog}
                          onSelect={(id) => setSelection({ type: "document", id })}
                          onStartDrag={startDrag}
                          selected={selection.type === "document" && selection.id === document.id}
                        />
                      ))}
                  </>
                ) : (
                  <Empty className="border-0 py-16">
                    <EmptyHeader>
                      <EmptyTitle>{copy.documents.noSearchResults}</EmptyTitle>
                    </EmptyHeader>
                  </Empty>
                )}
              </div>
            </ScrollArea>
          </section>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem onSelect={() => openFolderDialog(null)}>
            <FolderPlus />
            {copy.documents.addFolderRoot}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => openDocumentDialog(null)}>
            <FilePlus2 />
            {copy.documents.addDocument}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      <PreviewPane
        copy={copy}
        folder={selectedFolder}
        locale={locale}
        onOpenDocumentDialog={openDocumentDialog}
        onOpenFolderDialog={openFolderDialog}
        onRequestDeleteDocument={requestDeleteDocument}
        selectedDocument={selectedDocument}
        state={state}
      />

      <Dialog open={pendingMove !== null} onOpenChange={(open) => !open && setPendingMove(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{copy.documents.moveConfirmTitle}</DialogTitle>
            <DialogDescription>
              {pendingMove
                ? `${copy.documents.moveConfirmDescription} ${pendingMove.itemName} -> ${pendingMove.targetName}`
                : copy.documents.moveConfirmDescription}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button disabled={movingNodeKey !== null} onClick={() => setPendingMove(null)} type="button" variant="outline">
              {copy.documents.cancel}
            </Button>
            <Button disabled={movingNodeKey !== null} onClick={confirmPendingMove} type="button">
              {movingNodeKey ? copy.documents.moving : copy.documents.confirmMove}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={pendingDeleteDocument !== null} onOpenChange={(open) => !open && setPendingDeleteDocument(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{copy.documents.deleteConfirmTitle}</DialogTitle>
            <DialogDescription>
              {copy.documents.deleteConfirmDescription}
            </DialogDescription>
          </DialogHeader>
          {pendingDeleteDocument ? (
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <p className="truncate text-sm font-medium">{pendingDeleteDocument.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">{pendingDeleteDocument.folderName ?? copy.documents.unfiled}</p>
            </div>
          ) : null}
          <DialogFooter>
            <Button disabled={isDeletingDocument} onClick={() => setPendingDeleteDocument(null)} type="button" variant="outline">
              {copy.documents.cancel}
            </Button>
            <Button disabled={isDeletingDocument} onClick={deleteDocument} type="button" variant="destructive">
              {isDeletingDocument ? copy.documents.deletingDocument : copy.documents.deleteDocument}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={folderDialogParentId !== undefined} onOpenChange={(open) => !open && setFolderDialogParentId(undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{copy.documents.newFolder}</DialogTitle>
            <DialogDescription>
              {copy.documents.createIn}: {folderDialogParent?.name ?? copy.documents.root}
            </DialogDescription>
          </DialogHeader>
          <form className="flex flex-col gap-4" onSubmit={createFolder}>
            <div className="flex flex-col gap-2">
              <Label htmlFor="folder-name">{copy.documents.folderName}</Label>
              <Input
                autoFocus
                id="folder-name"
                onChange={(event) => setFolderName(event.target.value)}
                required
                value={folderName}
              />
            </div>
            <DialogFooter>
              <Button disabled={isCreatingFolder} type="submit">
                {isCreatingFolder ? copy.documents.creatingFolder : copy.documents.createFolder}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={documentDialogFolderId !== undefined} onOpenChange={(open) => !open && setDocumentDialogFolderId(undefined)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{copy.documents.createTitle}</DialogTitle>
            <DialogDescription>
              {copy.documents.createIn}: {documentDialogFolder?.name ?? copy.documents.root}
            </DialogDescription>
          </DialogHeader>
          <form className="flex flex-col gap-4" onSubmit={createDocument}>
            <div className="flex flex-col gap-2">
              <Label htmlFor="document-title">{copy.documents.title}</Label>
              <Input
                autoFocus
                id="document-title"
                onChange={(event) => setTitle(event.target.value)}
                placeholder={copy.documents.titlePlaceholder}
                required
                value={title}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="document-markdown">{copy.documents.initialMarkdownLabel}</Label>
              <Textarea
                className="min-h-52 font-mono"
                id="document-markdown"
                onChange={(event) => setMarkdown(event.target.value)}
                required
                value={markdown}
              />
            </div>
            <DialogFooter>
              <Button disabled={isCreatingDocument} type="submit">
                {isCreatingDocument ? copy.documents.creatingDocument : copy.documents.createAndOpen}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FolderNode({
  copy,
  depth,
  dropTargetKey,
  folder,
  movingNodeKey,
  onAllowDrop,
  onDeleteDocument,
  onDrop,
  onEndDrag,
  onOpenDocumentDialog,
  onOpenFolderDialog,
  onSelectDocument,
  onSelectFolder,
  onStartDrag,
  searchState,
  selectedDocumentId,
  selectedFolderId,
  state,
}: {
  copy: ReturnType<typeof getUiCopy>;
  depth: number;
  dropTargetKey: string | null;
  folder: DirectoryFolder;
  movingNodeKey: string | null;
  onAllowDrop: (event: DragEvent<HTMLElement>, targetFolderId: string | null) => void;
  onDeleteDocument: (documentId: string) => void;
  onDrop: (event: DragEvent<HTMLElement>, targetFolderId: string | null) => void;
  onEndDrag: () => void;
  onOpenDocumentDialog: (folderId: string | null) => void;
  onOpenFolderDialog: (parentId: string | null) => void;
  onSelectDocument: (id: string) => void;
  onSelectFolder: (id: string) => void;
  onStartDrag: (event: DragEvent<HTMLElement>, payload: DragPayload) => void;
  searchState: SearchState;
  selectedDocumentId: string | null;
  selectedFolderId: string | null;
  state: DirectoryState;
}) {
  if (!isFolderVisible(folder.id, searchState)) {
    return null;
  }

  const children = state.foldersByParentId.get(folder.id) ?? [];
  const documents = state.documentsByFolderId.get(folder.id) ?? [];
  const childCount = children.length + documents.length;
  const selected = selectedFolderId === folder.id;

  return (
    <div role="treeitem" aria-expanded aria-selected={selected}>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <Button
            aria-label={`${folder.name} ${childCount}`}
            className={cn(
              "h-auto w-full min-w-0 justify-start gap-2 overflow-hidden px-2 py-1.5",
              selected && "bg-secondary",
              dropTargetKey === folder.id && "ring-3 ring-ring/50",
            )}
            draggable
            onClick={() => onSelectFolder(folder.id)}
            onDragEnd={onEndDrag}
            onDragOver={(event) => onAllowDrop(event, folder.id)}
            onDragStart={(event) => onStartDrag(event, { type: "folder", id: folder.id })}
            onDrop={(event) => onDrop(event, folder.id)}
            style={{ paddingLeft: `${8 + depth * 18}px` }}
            variant="ghost"
          >
            <GripVertical className="text-muted-foreground" />
            {selected ? <FolderOpen /> : <Folder />}
            <span className="min-w-0 flex-1 truncate text-left">{folder.name}</span>
            <Badge className="hidden shrink-0 sm:inline-flex" variant="secondary">{childCount}</Badge>
          </Button>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem onSelect={() => onOpenFolderDialog(folder.id)}>
            <FolderPlus />
            {copy.documents.addFolderInFolder}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onOpenDocumentDialog(folder.id)}>
            <FilePlus2 />
            {copy.documents.addDocumentInFolder}
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={() => onSelectFolder(folder.id)}>
            <ChevronRight />
            {copy.documents.folderPreview}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      <div className="flex flex-col gap-1">
        {children.map((child) => (
          <FolderNode
            copy={copy}
            depth={depth + 1}
            dropTargetKey={dropTargetKey}
            folder={child}
            key={`folder:${child.id}`}
            movingNodeKey={movingNodeKey}
            onAllowDrop={onAllowDrop}
            onDeleteDocument={onDeleteDocument}
            onDrop={onDrop}
            onEndDrag={onEndDrag}
            onOpenDocumentDialog={onOpenDocumentDialog}
            onOpenFolderDialog={onOpenFolderDialog}
            onSelectDocument={onSelectDocument}
            onSelectFolder={onSelectFolder}
            onStartDrag={onStartDrag}
            searchState={searchState}
            selectedDocumentId={selectedDocumentId}
            selectedFolderId={selectedFolderId}
            state={state}
          />
        ))}
        {documents
          .filter((document) => isDocumentVisible(document.id, searchState))
          .map((document) => (
            <DocumentNode
              copy={copy}
              depth={depth + 1}
              document={document}
              key={`document:${document.id}`}
              moving={movingNodeKey === `document:${document.id}`}
              onDelete={onDeleteDocument}
              onEndDrag={onEndDrag}
              onOpenDocumentDialog={onOpenDocumentDialog}
              onSelect={onSelectDocument}
              onStartDrag={onStartDrag}
              selected={selectedDocumentId === document.id}
            />
          ))}
      </div>
    </div>
  );
}

function DocumentNode({
  copy,
  depth,
  document,
  moving,
  onDelete,
  onEndDrag,
  onOpenDocumentDialog,
  onSelect,
  onStartDrag,
  selected,
}: {
  copy: ReturnType<typeof getUiCopy>;
  depth: number;
  document: DirectoryDocument;
  moving: boolean;
  onDelete: (documentId: string) => void;
  onEndDrag: () => void;
  onOpenDocumentDialog: (folderId: string | null) => void;
  onSelect: (id: string) => void;
  onStartDrag: (event: DragEvent<HTMLElement>, payload: DragPayload) => void;
  selected: boolean;
}) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <Button
          aria-label={`${document.title} ${document.editableBranch?.name ?? copy.documents.none}`}
          className={cn("h-auto w-full min-w-0 justify-start gap-2 overflow-hidden px-2 py-1.5", selected && "bg-secondary", moving && "opacity-60")}
          draggable
          onClick={() => onSelect(document.id)}
          onDragEnd={onEndDrag}
          onDragStart={(event) => onStartDrag(event, { type: "document", id: document.id })}
          style={{ paddingLeft: `${8 + depth * 18}px` }}
          variant="ghost"
        >
          <GripVertical className="text-muted-foreground" />
          <FileText />
          <span className="min-w-0 flex-1 truncate text-left">{document.title}</span>
          {document.editableBranch ? (
            <Badge className="hidden shrink-0 sm:inline-flex" variant="secondary">{document.editableBranch.name}</Badge>
          ) : null}
        </Button>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem asChild>
          <Link href={`/documents/${encodeURIComponent(document.id)}/workbench`}>
            <ChevronRight />
            {copy.documents.openWorkbench}
          </Link>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => onOpenDocumentDialog(document.folderId)}>
          <FilePlus2 />
          {copy.documents.addDocumentInFolder}
        </ContextMenuItem>
        <ContextMenuItem variant="destructive" onSelect={() => onDelete(document.id)}>
          <Trash2 />
          {copy.documents.deleteDocument}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

function PreviewPane({
  copy,
  folder,
  locale,
  onOpenDocumentDialog,
  onOpenFolderDialog,
  onRequestDeleteDocument,
  selectedDocument,
  state,
}: {
  copy: ReturnType<typeof getUiCopy>;
  folder: DirectoryFolder | null;
  locale: UiLocale;
  onOpenDocumentDialog: (folderId: string | null) => void;
  onOpenFolderDialog: (parentId: string | null) => void;
  onRequestDeleteDocument: (documentId: string) => void;
  selectedDocument: DirectoryDocument | null;
  state: DirectoryState;
}) {
  if (selectedDocument) {
    const previewParagraphs = selectedDocument.preview.text.split(/\n{2,}/).filter(Boolean);

    return (
      <section className="flex min-w-0 flex-col rounded-lg border border-border bg-card">
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-normal text-muted-foreground">{copy.documents.documentInfo}</p>
            <h2 className="mt-2 truncate text-2xl font-semibold">{selectedDocument.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {selectedDocument.folderName ?? copy.documents.unfiled}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button onClick={() => onRequestDeleteDocument(selectedDocument.id)} type="button" variant="outline">
              <Trash2 data-icon="inline-start" />
              {copy.documents.deleteDocument}
            </Button>
            <Button asChild>
              <Link href={withUiLocale(`/documents/${encodeURIComponent(selectedDocument.id)}/workbench`, locale)}>
                {copy.documents.openWorkbench}
                <ChevronRight data-icon="inline-end" />
              </Link>
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
          <InfoCell label={copy.documents.branch} value={selectedDocument.editableBranch?.name ?? copy.documents.none} />
          <InfoCell label={copy.documents.wordCount} value={formatNumber(selectedDocument.wordCount, locale)} />
          <InfoCell label={copy.documents.sections} value={formatNumber(selectedDocument.sectionCount, locale)} />
          <InfoCell label={copy.documents.updated} value={formatTimestamp(selectedDocument.updatedAt)} />
        </div>
        <div className="flex flex-1 flex-col gap-4 p-5">
          <div className="rounded-lg border border-border bg-muted/30 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium">
                <GitBranch />
                {copy.documents.previewSummary}
              </div>
              <Badge variant="secondary">
                {selectedDocument.preview.branchName ?? selectedDocument.editableBranch?.name ?? copy.documents.none}
              </Badge>
            </div>
            {selectedDocument.preview.isEmpty ? (
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {copy.documents.previewUnavailable}
              </p>
            ) : (
              <div className="mt-3 flex flex-col gap-3 text-sm leading-6 text-foreground">
                {previewParagraphs.map((paragraph, index) => (
                  <p key={`${index}:${paragraph}`}>{paragraph}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (folder) {
    const documents = state.documentsByFolderId.get(folder.id) ?? [];
    const folders = state.foldersByParentId.get(folder.id) ?? [];
    return (
      <section className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-normal text-muted-foreground">{copy.documents.folderPreview}</p>
            <h2 className="mt-2 text-2xl font-semibold">{folder.name}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{copy.documents.folderPreviewBody}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button aria-label={`${copy.documents.addFolderInFolder}: ${folder.name}`} onClick={() => onOpenFolderDialog(folder.id)} variant="outline">
              <FolderPlus data-icon="inline-start" />
              {copy.documents.newFolder}
            </Button>
            <Button aria-label={`${copy.documents.addDocumentInFolder}: ${folder.name}`} onClick={() => onOpenDocumentDialog(folder.id)}>
              <FilePlus2 data-icon="inline-start" />
              {copy.documents.addDocument}
            </Button>
          </div>
        </div>
        <Separator className="my-5" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InfoCell label={copy.documents.folderCountUnit} value={formatNumber(folders.length, locale)} />
          <InfoCell label={copy.documents.documentCountUnit} value={formatNumber(documents.length, locale)} />
        </div>
      </section>
    );
  }

  return (
    <section className="flex min-w-0 rounded-lg border border-border bg-card">
      <Empty>
        <EmptyMedia variant="icon">
          <FileText />
        </EmptyMedia>
        <EmptyHeader>
          <EmptyTitle>{copy.documents.selectFromTree}</EmptyTitle>
          <EmptyDescription>{copy.documents.selectFromTreeBody}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </section>
  );
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card p-4">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-2 truncate text-sm font-semibold">{value}</dd>
    </div>
  );
}

interface DirectoryState {
  documents: DirectoryDocument[];
  documentsByFolderId: Map<string | null, DirectoryDocument[]>;
  folders: DirectoryFolder[];
  foldersById: Map<string, DirectoryFolder>;
  foldersByParentId: Map<string | null, DirectoryFolder[]>;
}

interface SearchState {
  active: boolean;
  documentIds: Set<string> | null;
  folderIds: Set<string> | null;
  hasResults: boolean;
}

function buildSearchState(queryInput: string, state: DirectoryState): SearchState {
  const query = normalize(queryInput);
  if (!query) {
    return { active: false, documentIds: null, folderIds: null, hasResults: true };
  }

  const documentIds = new Set<string>();
  const folderIds = new Set<string>();
  const addAncestors = (folderId: string | null) => {
    let current = folderId;
    while (current) {
      folderIds.add(current);
      current = state.foldersById.get(current)?.parentId ?? null;
    }
  };

  for (const folder of state.folders) {
    if (normalize(folder.name).includes(query)) {
      folderIds.add(folder.id);
      addAncestors(folder.parentId);
    }
  }

  for (const document of state.documents) {
    if (normalize(`${document.title} ${document.folderName ?? ""} ${document.preview.text}`).includes(query)) {
      documentIds.add(document.id);
      addAncestors(document.folderId);
    }
  }

  return {
    active: true,
    documentIds,
    folderIds,
    hasResults: documentIds.size > 0 || folderIds.size > 0,
  };
}

function isFolderVisible(folderId: string, searchState: SearchState) {
  return !searchState.active || Boolean(searchState.folderIds?.has(folderId));
}

function isDocumentVisible(documentId: string, searchState: SearchState) {
  return !searchState.active || Boolean(searchState.documentIds?.has(documentId));
}

function canDrop(payload: DragPayload, folderId: string | null, state: DirectoryState) {
  if (payload.type === "document") {
    const document = state.documents.find((candidate) => candidate.id === payload.id);
    return Boolean(document && document.folderId !== folderId);
  }

  const folder = state.foldersById.get(payload.id);
  if (!folder || folder.parentId === folderId || payload.id === folderId) {
    return false;
  }
  return !folderId || !isFolderDescendant(folderId, payload.id, state.foldersById);
}

function isFolderDescendant(folderId: string, ancestorId: string, foldersById: Map<string, DirectoryFolder>) {
  let currentId: string | null = folderId;
  while (currentId) {
    if (currentId === ancestorId) {
      return true;
    }
    currentId = foldersById.get(currentId)?.parentId ?? null;
  }
  return false;
}

function nextDocumentSortOrder(folderId: string | null, state: DirectoryState) {
  const siblings = state.documentsByFolderId.get(folderId) ?? [];
  return Math.max(0, ...siblings.map((document) => document.sortOrder)) + 1000;
}

function nextFolderSortOrder(parentId: string | null, state: DirectoryState) {
  const siblings = state.foldersByParentId.get(parentId) ?? [];
  return Math.max(0, ...siblings.map((folder) => folder.sortOrder)) + 1000;
}

function readDragPayload(event: DragEvent<HTMLElement>): DragPayload | null {
  try {
    const raw = event.dataTransfer.getData("application/x-officecowork-node");
    if (!raw) {
      return null;
    }
    const payload = JSON.parse(raw) as DragPayload;
    return payload && (payload.type === "document" || payload.type === "folder") ? payload : null;
  } catch {
    return null;
  }
}

function compareFolders(a: DirectoryFolder, b: DirectoryFolder) {
  return a.sortOrder - b.sortOrder || compareDirectoryText(a.name, b.name) || a.id.localeCompare(b.id);
}

function compareDocuments(a: DirectoryDocument, b: DirectoryDocument) {
  return a.sortOrder - b.sortOrder || compareDirectoryText(a.title, b.title) || a.id.localeCompare(b.id);
}

function compareDirectoryText(a: string, b: string) {
  return a.localeCompare(b, "en-US", { numeric: true, sensitivity: "base" })
    || a.localeCompare(b, "en-US", { numeric: true, sensitivity: "variant" });
}

function normalize(value: string) {
  return value.trim().toLowerCase();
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

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
