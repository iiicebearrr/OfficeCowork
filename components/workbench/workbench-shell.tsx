"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bell, FileText, GitBranch, Menu, Search, ShieldCheck, Star, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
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
  const [lockStatus, setLockStatus] = useState<LockStatus>({ state: "idle" });

  const documentPath = useMemo(() => encodeURIComponent(documentId), [documentId]);
  const branchId = branch.id;
  const selectedSection = useMemo(() => (
    sections.find((section) => section.id === selectedSectionId) ?? sections[0] ?? null
  ), [sections, selectedSectionId]);
  const sectionId = selectedSection?.id ?? "";
  const markdown = sectionId ? sectionMarkdownById[sectionId] ?? "" : "";
  const autosaveTimerRef = useRef<number | null>(null);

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
    setSaveStatus((current) => ({
      ...current,
      state: "dirty",
      error: undefined,
    }));
  }, [sectionId]);

  const selectSection = useCallback((nextSectionId: string) => {
    setSelectedSectionId(nextSectionId);
    setSaveStatus((current) => ({
      ...current,
      state: current.state === "saving" ? current.state : "current",
      error: undefined,
    }));
  }, []);

  const saveMarkdown = useCallback(async () => {
    if (!sectionId) {
      setSaveStatus({
        state: "error",
        error: copy.noSectionSelected,
      });
      return;
    }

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
          sectionId,
          markdown,
        },
      );

      setSaveStatus({
        state: result.saveState === "saved_to_workspace"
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
    if (saveStatus.state !== "dirty" || !sectionId) {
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
  }, [saveStatus.state, sectionId, markdown, saveMarkdown]);

  const headerActions = [
    { icon: Search, label: copy.search },
    { icon: Bell, label: copy.notifications },
    { icon: Users, label: copy.collaborators },
    { icon: ShieldCheck, label: copy.permissions },
  ];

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
          <Button aria-label={copy.toggleNavigation} size="icon" title={copy.toggleNavigation} type="button" variant="ghost">
            <Menu />
          </Button>
          <div className="hidden min-w-0 items-center gap-2 md:flex">
            <h1 className="truncate text-lg font-semibold">{title}</h1>
            <Star className="text-muted-foreground" size={17} />
            <div className="ml-3 flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-1.5 text-sm">
              <GitBranch size={15} className="text-muted-foreground" />
              <span>{copy.branch}: {branch.name}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 text-muted-foreground">
          {headerActions.map(({ icon: Icon, label }) => (
            <Button
              aria-label={label}
              className="hidden sm:inline-flex"
              key={label}
              size="icon"
              title={label}
              type="button"
              variant="ghost"
            >
              <Icon size={17} />
            </Button>
          ))}
          <div className="ml-1 grid size-9 place-items-center rounded-full bg-muted text-sm font-medium text-foreground">
            AB
          </div>
        </div>
      </header>

      <div className="grid min-h-0 grid-cols-[86px_minmax(0,1fr)] overflow-hidden">
        <nav className="flex min-h-0 flex-col border-r border-border bg-card">
          <div className="flex flex-1 flex-col gap-2 p-2">
            <WorkspaceModeButton
              active={mode === "document"}
              icon={<FileText className="size-4" />}
              label={copy.currentDocument}
              onClick={() => setMode("document")}
            />
            <WorkspaceModeButton
              active={mode === "branches"}
              icon={<GitBranch className="size-4" />}
              label={copy.branches}
              onClick={() => setMode("branches")}
            />
          </div>
          <Separator />
          <div className="px-2 py-3 text-center text-[11px] text-muted-foreground">
            {copy.workbench}
          </div>
        </nav>

        {mode === "document" ? (
          <DocumentWorkspaceView
            branchId={branch.id}
            branchName={branch.name}
            copy={copy}
            documentId={documentId}
            markdown={markdown}
            onChangeMarkdown={handleMarkdownChange}
            onSaveMarkdown={saveMarkdown}
            onSelectSection={selectSection}
            saveStatus={saveStatus}
            sectionTitle={selectedSection?.title ?? copy.noSectionSelected}
            sections={sections}
            selectedSectionId={sectionId}
            title={title}
          />
        ) : (
          <BranchWorkspaceView
            branches={branches}
            copy={copy}
            currentBranchId={branch.id}
            locale={locale}
            sections={sections}
          />
        )}
      </div>

      <StatusBar
        branchId={branch.name}
        copy={copy}
        lockStatus={lockStatus}
        onAcquireLock={acquireLock}
        saveStatus={saveStatus}
      />
    </div>
  );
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
    <button
      aria-pressed={active}
      className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-md px-2 text-[11px] font-medium transition ${
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
      onClick={onClick}
      type="button"
    >
      {icon}
      <span className="leading-tight">{label}</span>
    </button>
  );
}
