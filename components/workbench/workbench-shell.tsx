"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FileText, GitBranch } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { DocumentBranchListItem } from "@/src/lib/documents/branches";
import type { UiCopy, UiLocale } from "@/src/lib/ui/i18n";
import { BranchWorkspaceView } from "./branch-workspace-view";
import { DocumentWorkspaceView } from "./document-workspace-view";
import { StatusBar } from "./status-bar";

export interface SaveStatus {
  state: "current" | "dirty" | "saving" | "saved_to_workspace" | "error";
  error?: string;
  previewJobId?: string;
  checkpointCommit?: string;
}

export interface LockStatus {
  state: "idle" | "acquiring" | "active" | "error";
  error?: string;
  userId?: string;
  expiresAt?: string;
}

export interface AgentStatus {
  state: "idle" | "running" | "success" | "error";
  error?: string;
  patchType?: string;
  additions?: number;
  summary?: string;
}

export interface ReviewStatus {
  state: "idle" | "loading" | "success" | "error";
  error?: string;
  reviewId?: string;
  status?: string;
  approveState: "idle" | "loading" | "success" | "error";
  approveError?: string;
  mergeState: "idle" | "loading" | "success" | "error";
  mergeError?: string;
  mergeJobId?: string;
  tagState: "idle" | "loading" | "success" | "error";
  tagError?: string;
  tagName?: string;
  tagsState: "idle" | "loading" | "success" | "error";
  tagsError?: string;
  tags: VersionTagListItem[];
}

export interface ImportStatus {
  state: "idle" | "loading" | "success" | "error";
  error?: string;
  importId?: string;
  jobId?: string;
  importState?: string;
  sourceFilename?: string;
  comparison?: ImportComparison;
  acceptedSectionIds?: string[];
}

export interface VersionTagListItem {
  id: string;
  tagName: string;
  commitHash: string;
  releaseNotes: string | null;
  createdAt: string;
  createdBy: string;
}

export interface ImportComparisonSection {
  id: string;
  title: string;
  status: string;
  currentSectionId: string | null;
  importedSectionId: string | null;
  accepted?: boolean;
}

export interface ImportComparison {
  sections: ImportComparisonSection[];
}

interface AutosaveResponse {
  saveState?: string;
  previewJobId?: string;
  checkpointCommit?: string;
}

interface LockResponse {
  lock?: {
    status?: string;
    userId?: string;
    expiresAt?: string;
  };
}

export interface WorkbenchShellSection {
  id: string;
  title: string;
  level: number;
  titlePath: string[];
  markdown: string;
  outlineItems?: WorkbenchOutlineItem[];
}

export interface WorkbenchOutlineItem {
  id: string;
  title: string;
  level: number;
  line: number;
}

export interface EditorFocusTarget {
  sectionId: string;
  line: number;
  token: number;
}

export interface WorkbenchShellProps {
  copy: UiCopy["workbench"];
  documentId: string;
  locale: UiLocale;
  title: string;
  branch: {
    id: string;
    name: string;
  };
  branches: DocumentBranchListItem[];
  sections: WorkbenchShellSection[];
  selectedSectionId: string;
}

type WorkbenchMode = "document" | "branches";

const AUTOSAVE_DEBOUNCE_MS = 900;

function workbenchLocalCopy(locale: UiLocale) {
  if (locale === "en") {
    return {
      autoSaveOff: "Autosave: Off",
      autoSaveOn: "Autosave: On",
      sync: "Sync",
      version: "Version",
    };
  }

  return {
    autoSaveOff: "自动保存: 关",
    autoSaveOn: "自动保存: 开",
    sync: "同步",
    version: "当前版本",
  };
}

async function postJson<TResponse>(url: string, body: Record<string, unknown>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await readJsonResponse(response);

  if (!response.ok) {
    throw new Error(apiErrorMessage(payload, response.status));
  }

  return payload as TResponse;
}

async function readJsonResponse(response: Response) {
  try {
    return await response.json() as unknown;
  } catch {
    return null;
  }
}

function apiErrorMessage(payload: unknown, status: number) {
  if (payload && typeof payload === "object") {
    const candidate = payload as Record<string, unknown>;
    if (typeof candidate.error === "string" && candidate.error.trim()) {
      return candidate.error;
    }
    if (typeof candidate.message === "string" && candidate.message.trim()) {
      return candidate.message;
    }
  }

  return `Request failed (${status})`;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Request failed";
}

export function WorkbenchShell({
  branch,
  branches,
  copy,
  documentId,
  locale,
  sections,
  selectedSectionId: initialSelectedSectionId,
  title,
}: WorkbenchShellProps) {
  const [mode, setMode] = useState<WorkbenchMode>("document");
  const [selectedSectionId, setSelectedSectionId] = useState(
    initialSelectedSectionId || sections[0]?.id || "",
  );
  const [sectionMarkdownById, setSectionMarkdownById] = useState(() => (
    Object.fromEntries(sections.map((section) => [section.id, section.markdown]))
  ));
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ state: "current" });
  const [, setLockStatus] = useState<LockStatus>({ state: "idle" });
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(true);
  const [dirtySectionIds, setDirtySectionIds] = useState<Set<string>>(() => new Set());
  const [editorFocusTarget, setEditorFocusTarget] = useState<EditorFocusTarget | null>(null);

  const localCopy = useMemo(() => workbenchLocalCopy(locale), [locale]);
  const documentPath = useMemo(() => encodeURIComponent(documentId), [documentId]);
  const branchId = branch.id;
  const editorFocusTokenRef = useRef(0);
  const visibleSections = useMemo(() => (
    sections.map((section) => {
      const outlineItems = parseMarkdownOutline(sectionMarkdownById[section.id] ?? section.markdown);
      const heading = outlineItems[0]?.title ?? null;

      if (!heading || heading === section.title) {
        return {
          ...section,
          outlineItems,
        };
      }

      return {
        ...section,
        title: heading,
        titlePath: section.titlePath.length > 0
          ? [...section.titlePath.slice(0, -1), heading]
          : [heading],
        outlineItems,
      };
    })
  ), [sectionMarkdownById, sections]);
  const selectedSection = useMemo(() => (
    visibleSections.find((section) => section.id === selectedSectionId) ?? visibleSections[0] ?? null
  ), [selectedSectionId, visibleSections]);
  const sectionId = selectedSection?.id ?? "";
  const markdown = sectionId ? sectionMarkdownById[sectionId] ?? "" : "";
  const hasUnsavedChanges = dirtySectionIds.size > 0;
  const autosaveTimerRef = useRef<number | null>(null);
  const sectionMarkdownByIdRef = useRef(sectionMarkdownById);

  useEffect(() => {
    sectionMarkdownByIdRef.current = sectionMarkdownById;
  }, [sectionMarkdownById]);

  const acquireLock = useCallback(async () => {
    if (!sectionId) {
      setLockStatus({ state: "idle" });
      return;
    }

    setLockStatus({ state: "acquiring" });

    try {
      const result = await postJson<LockResponse>("/api/locks", {
        documentId,
        branchId,
        sectionId,
      });

      setLockStatus({
        state: result.lock?.status === "active" ? "active" : "idle",
        userId: result.lock?.userId,
        expiresAt: result.lock?.expiresAt,
      });
    } catch (error) {
      setLockStatus({
        state: "error",
        error: errorMessage(error),
      });
    }
  }, [branchId, documentId, sectionId]);

  useEffect(() => {
    void acquireLock();
  }, [acquireLock]);

  const handleMarkdownChange = useCallback((value: string) => {
    setSectionMarkdownById((current) => ({
      ...current,
      [sectionId]: value,
    }));
    setDirtySectionIds((current) => {
      if (!sectionId) {
        return current;
      }

      const next = new Set(current);
      next.add(sectionId);
      return next;
    });
    setSaveStatus((current) => ({
      ...current,
      state: "dirty",
      error: undefined,
    }));
  }, [sectionId]);

  const selectSection = useCallback((nextSectionId: string, line?: number) => {
    setSelectedSectionId(nextSectionId);
    setEditorFocusTarget(typeof line === "number"
      ? {
          sectionId: nextSectionId,
          line,
          token: ++editorFocusTokenRef.current,
        }
      : null);
    setSaveStatus((current) => ({
      ...current,
      state: current.state === "saving"
        ? current.state
        : dirtySectionIds.has(nextSectionId)
          ? "dirty"
          : "current",
      error: undefined,
    }));
  }, [dirtySectionIds]);

  const toggleAutoSave = useCallback(() => {
    setAutoSaveEnabled((current) => !current);
  }, []);

  const saveMarkdown = useCallback(async () => {
    if (!sectionId) {
      setSaveStatus({
        state: "error",
        error: copy.noSectionSelected,
      });
      return;
    }

    const savedSectionId = sectionId;
    const savedMarkdown = markdown;

    setSaveStatus((current) => ({
      ...current,
      state: "saving",
      error: undefined,
    }));

    try {
      const result = await postJson<AutosaveResponse>(
        `/api/documents/${documentPath}/autosave`,
        {
          branchId,
          sectionId: savedSectionId,
          markdown: savedMarkdown,
        },
      );

      const currentMarkdown = sectionMarkdownByIdRef.current[savedSectionId] ?? "";
      const sectionStillDirty = currentMarkdown !== savedMarkdown;

      setDirtySectionIds((current) => {
        if (sectionStillDirty) {
          return current;
        }

        const next = new Set(current);
        next.delete(savedSectionId);
        return next;
      });
      setSaveStatus({
        state: sectionStillDirty
          ? "dirty"
          : result.saveState === "saved_to_workspace"
            ? "saved_to_workspace"
            : "current",
        previewJobId: result.previewJobId,
        checkpointCommit: result.checkpointCommit,
      });
    } catch (error) {
      setSaveStatus((current) => ({
        ...current,
        state: "error",
        error: errorMessage(error),
      }));
    }
  }, [branchId, copy.noSectionSelected, documentPath, markdown, sectionId]);

  useEffect(() => {
    if (!autoSaveEnabled || saveStatus.state !== "dirty" || !sectionId) {
      return;
    }

    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = window.setTimeout(() => {
      void saveMarkdown();
      autosaveTimerRef.current = null;
    }, AUTOSAVE_DEBOUNCE_MS);

    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
  }, [autoSaveEnabled, saveStatus.state, sectionId, markdown, saveMarkdown]);

  useEffect(() => {
    const handleSaveShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveMarkdown();
      }
    };

    window.addEventListener("keydown", handleSaveShortcut);
    return () => window.removeEventListener("keydown", handleSaveShortcut);
  }, [saveMarkdown]);

  return (
    <div className="grid h-screen overflow-hidden grid-rows-[64px_minmax(0,1fr)_34px] bg-background text-foreground">
      <header className="flex min-w-0 items-center justify-between border-b border-border bg-card px-4">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="grid size-8 place-items-center rounded-md bg-primary text-sm font-semibold text-primary-foreground">
              OC
            </div>
            <span className="text-lg font-semibold text-primary">OfficeCowork</span>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-lg font-semibold">{title}</h1>
            <div className="ml-3 flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-1.5 text-sm">
              <GitBranch className="text-muted-foreground" />
              <span>{copy.branch}: {branch.name}</span>
            </div>
          </div>
        </div>
      </header>

      <div className="grid min-h-0 grid-cols-[64px_minmax(0,1fr)] overflow-hidden">
        <nav className="flex min-h-0 flex-col border-r border-border bg-card">
          <TooltipProvider>
            <div className="flex flex-1 flex-col items-center gap-2 p-2">
              <WorkspaceModeButton
                active={mode === "document"}
                icon={<FileText />}
                label={copy.currentDocument}
                onClick={() => setMode("document")}
              />
              <WorkspaceModeButton
                active={mode === "branches"}
                icon={<GitBranch />}
                label={copy.branches}
                onClick={() => setMode("branches")}
              />
            </div>
          </TooltipProvider>
        </nav>

        {mode === "document" ? (
          <DocumentWorkspaceView
            autoSaveEnabled={autoSaveEnabled}
            autoSaveLabel={autoSaveEnabled ? localCopy.autoSaveOn : localCopy.autoSaveOff}
            branchId={branch.id}
            branchName={branch.name}
            copy={copy}
            documentId={documentId}
            markdown={markdown}
            onChangeMarkdown={handleMarkdownChange}
            onSaveMarkdown={saveMarkdown}
            onSelectSection={selectSection}
            onToggleAutoSave={toggleAutoSave}
            saveStatus={saveStatus}
            sectionTitle={selectedSection?.title ?? copy.noSectionSelected}
            sections={visibleSections}
            selectedSectionId={sectionId}
            editorFocusTarget={editorFocusTarget?.sectionId === sectionId ? editorFocusTarget : null}
            title={title}
          />
        ) : (
          <BranchWorkspaceView
            branches={branches}
            copy={copy}
            currentBranchId={branch.id}
            locale={locale}
            sections={visibleSections}
          />
        )}
      </div>

      <StatusBar
        copy={copy}
        hasUnsavedChanges={hasUnsavedChanges}
        locale={locale}
        saveStatus={saveStatus}
        syncLabel={localCopy.sync}
        versionLabel={localCopy.version}
        versionName={branch.name}
      />
    </div>
  );
}

function parseMarkdownOutline(markdown: string): WorkbenchOutlineItem[] {
  return markdown.split("\n").flatMap((line, index) => {
    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    const title = match?.[2]?.trim();

    if (!match || !title) {
      return [];
    }

    return [{
      id: `${index + 1}-${slugHeading(title)}`,
      title,
      level: match[1].length,
      line: index + 1,
    }];
  });
}

function slugHeading(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    || "heading";
}

function WorkspaceModeButton({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={label}
          aria-pressed={active}
          onClick={onClick}
          size="icon-lg"
          type="button"
          variant={active ? "default" : "ghost"}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
