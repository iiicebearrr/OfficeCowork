"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  GitBranch,
  Menu,
  Search,
  ShieldCheck,
  Star,
  Users,
} from "lucide-react";
import { AgentPanel } from "./agent-panel";
import { DocumentOutline } from "./document-outline";
import { ImportComparePanel } from "./import-compare-panel";
import { MarkdownEditor } from "./markdown-editor";
import { OfficePreview } from "./office-preview";
import { ReviewPanel } from "./review-panel";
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
}

export interface ImportStatus {
  state: "idle" | "loading" | "success" | "error";
  error?: string;
  importId?: string;
  jobId?: string;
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

interface AgentDiffResponse {
  patch?: {
    type?: string;
    replacementMarkdown?: string;
  };
  diff?: Array<{
    op?: number;
    text?: string;
  }>;
}

interface ReviewResponse {
  reviewId?: string;
  status?: string;
}

interface MergeResponse {
  mergeJobId?: string;
}

interface ApproveReviewResponse {
  reviewId?: string;
  status?: string;
}

interface VersionTagResponse {
  tagName?: string;
}

interface ImportAcceptResponse {
  jobId?: string;
}

interface ImportUploadResponse {
  importId?: string;
  jobId?: string;
}

export interface WorkbenchShellSection {
  id: string;
  title: string;
  level: number;
  titlePath: string[];
  markdown: string;
}

export interface WorkbenchShellProps {
  documentId: string;
  title: string;
  branch: {
    id: string;
    name: string;
  };
  sections: WorkbenchShellSection[];
  selectedSectionId: string;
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
  documentId,
  sections,
  selectedSectionId: initialSelectedSectionId,
  title,
}: WorkbenchShellProps) {
  const [selectedSectionId, setSelectedSectionId] = useState(
    initialSelectedSectionId || sections[0]?.id || "",
  );
  const [sectionMarkdownById, setSectionMarkdownById] = useState(() => (
    Object.fromEntries(sections.map((section) => [section.id, section.markdown]))
  ));
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ state: "current" });
  const [lockStatus, setLockStatus] = useState<LockStatus>({ state: "idle" });
  const [agentStatus, setAgentStatus] = useState<AgentStatus>({ state: "idle" });
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>({
    state: "idle",
    approveState: "idle",
    mergeState: "idle",
    tagState: "idle",
  });
  const [importStatus, setImportStatus] = useState<ImportStatus>({ state: "idle" });

  const documentPath = useMemo(() => encodeURIComponent(documentId), [documentId]);
  const branchId = branch.id;
  const selectedSection = useMemo(() => (
    sections.find((section) => section.id === selectedSectionId) ?? sections[0] ?? null
  ), [sections, selectedSectionId]);
  const sectionId = selectedSection?.id ?? "";
  const markdown = sectionId ? sectionMarkdownById[sectionId] ?? "" : "";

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
      setReviewStatus((current) => ({
        ...current,
        error: undefined,
        approveError: undefined,
        mergeError: undefined,
      }));
  }, []);

  const saveMarkdown = useCallback(async () => {
    if (!sectionId) {
      setSaveStatus({
        state: "error",
        error: "No section selected",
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
  }, [branchId, documentPath, markdown, sectionId]);

  const runAgentDiff = useCallback(async (instruction: string) => {
    const trimmedInstruction = instruction.trim();
    if (!trimmedInstruction) {
      setAgentStatus({
        state: "error",
        error: "Instruction is required",
      });
      return;
    }

    setAgentStatus({ state: "running" });

    try {
      const result = await postJson<AgentDiffResponse>("/api/agent/section-diff", {
        documentId,
        branchId,
        sectionId,
        instruction: trimmedInstruction,
        sectionMarkdown: markdown,
      });

      const addedParts = result.diff?.filter((part) => part.op === 1) ?? [];
      setAgentStatus({
        state: "success",
        patchType: result.patch?.type ?? "unknown_patch",
        additions: addedParts.length,
        summary: addedParts[0]?.text?.trim()
          || result.patch?.replacementMarkdown?.trim()
          || "Patch returned",
      });
    } catch (error) {
      setAgentStatus({
        state: "error",
        error: errorMessage(error),
      });
    }
  }, [branchId, documentId, markdown, sectionId]);

  const requestReview = useCallback(async () => {
    setReviewStatus((current) => ({
      ...current,
      state: "loading",
      error: undefined,
    }));

    try {
      const result = await postJson<ReviewResponse>(
        `/api/documents/${documentPath}/review`,
        { branchId },
      );

      setReviewStatus((current) => ({
        ...current,
        state: "success",
        reviewId: result.reviewId,
        status: result.status,
        error: undefined,
      }));
    } catch (error) {
      setReviewStatus((current) => ({
        ...current,
        state: "error",
        error: errorMessage(error),
      }));
    }
  }, [branchId, documentPath]);

  const mergeReview = useCallback(async () => {
    setReviewStatus((current) => ({
      ...current,
      mergeState: "loading",
      mergeError: undefined,
    }));

    try {
      const result = await postJson<MergeResponse>(
        `/api/documents/${documentPath}/merge`,
        {
          branchId,
          ...(reviewStatus.reviewId ? { reviewId: reviewStatus.reviewId } : {}),
        },
      );

      setReviewStatus((current) => ({
        ...current,
        mergeState: "success",
        mergeJobId: result.mergeJobId,
        mergeError: undefined,
      }));
    } catch (error) {
      setReviewStatus((current) => ({
        ...current,
        mergeState: "error",
        mergeError: errorMessage(error),
      }));
    }
  }, [branchId, documentPath, reviewStatus.reviewId]);

  const approveReviewRequest = useCallback(async () => {
    if (!reviewStatus.reviewId) {
      setReviewStatus((current) => ({
        ...current,
        approveState: "error",
        approveError: "Request a review before approving it",
      }));
      return;
    }

    setReviewStatus((current) => ({
      ...current,
      approveState: "loading",
      approveError: undefined,
    }));

    try {
      const result = await postJson<ApproveReviewResponse>(
        `/api/documents/${documentPath}/review/${encodeURIComponent(reviewStatus.reviewId)}/approve`,
        {},
      );

      setReviewStatus((current) => ({
        ...current,
        approveState: "success",
        status: result.status,
        approveError: undefined,
      }));
    } catch (error) {
      setReviewStatus((current) => ({
        ...current,
        approveState: "error",
        approveError: errorMessage(error),
      }));
    }
  }, [documentPath, reviewStatus.reviewId]);

  const createTag = useCallback(async (tagName: string) => {
    const trimmedTagName = tagName.trim();
    if (!trimmedTagName) {
      setReviewStatus((current) => ({
        ...current,
        tagState: "error",
        tagError: "Tag name is required",
      }));
      return;
    }

    setReviewStatus((current) => ({
      ...current,
      tagState: "loading",
      tagError: undefined,
    }));

    try {
      const result = await postJson<VersionTagResponse>(
        `/api/documents/${documentPath}/tags`,
        { tagName: trimmedTagName },
      );

      setReviewStatus((current) => ({
        ...current,
        tagState: "success",
        tagName: result.tagName ?? trimmedTagName,
        tagError: undefined,
      }));
    } catch (error) {
      setReviewStatus((current) => ({
        ...current,
        tagState: "error",
        tagError: errorMessage(error),
      }));
    }
  }, [documentPath]);

  const acceptImport = useCallback(async () => {
    if (!importStatus.importId) {
      setImportStatus({
        state: "error",
        error: "Upload a DOCX before accepting imported sections",
      });
      return;
    }

    setImportStatus({ state: "loading" });

    try {
      const result = await postJson<ImportAcceptResponse>(`/api/imports/${encodeURIComponent(importStatus.importId)}/accept`, {
        acceptedSectionIds: [sectionId],
      });

      setImportStatus({
        state: "success",
        importId: importStatus.importId,
        jobId: result.jobId,
      });
    } catch (error) {
      setImportStatus({
        state: "error",
        error: errorMessage(error),
      });
    }
  }, [importStatus.importId, sectionId]);

  const uploadImport = useCallback(async (file: File) => {
    setImportStatus({ state: "loading" });

    try {
      const formData = new FormData();
      formData.set("file", file);
      formData.set("branchId", branchId);
      const response = await fetch(`/api/documents/${documentPath}/import`, {
        method: "POST",
        body: formData,
      });
      const payload = await readJsonResponse(response) as ImportUploadResponse | null;

      if (!response.ok) {
        throw new Error(apiErrorMessage(payload, response.status));
      }

      setImportStatus({
        state: "success",
        importId: payload?.importId,
        jobId: payload?.jobId,
      });
    } catch (error) {
      setImportStatus({
        state: "error",
        error: errorMessage(error),
      });
    }
  }, [branchId, documentPath]);

  return (
    <div className="grid h-screen overflow-hidden grid-rows-[64px_minmax(0,1fr)_34px] bg-[#f4f6f8] text-[#111827]">
      <header className="flex min-w-0 items-center justify-between border-b border-[#dde3ea] bg-white px-4">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="grid size-8 place-items-center rounded-md bg-blue-600 text-sm font-semibold text-white">
              OC
            </div>
            <span className="text-lg font-semibold text-blue-700">OfficeCowork</span>
          </div>
          <button
            aria-label="Toggle navigation"
            className="grid size-9 place-items-center rounded-md border border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50"
            title="Toggle navigation"
            type="button"
          >
            <Menu size={18} />
          </button>
          <div className="hidden min-w-0 items-center gap-2 md:flex">
            <h1 className="truncate text-lg font-semibold">{title}</h1>
            <Star className="text-slate-300" size={17} />
            <div className="ml-3 flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm">
              <GitBranch size={15} className="text-slate-500" />
              <span>Branch: {branch.name}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-slate-600">
          {[
            ["Search", Search],
            ["Notifications", Bell],
            ["Collaborators", Users],
            ["Permissions", ShieldCheck],
          ].map(([label, Icon]) => (
            <button
              aria-label={label as string}
              className="hidden size-9 place-items-center rounded-md border border-transparent hover:border-slate-200 hover:bg-slate-50 sm:grid"
              key={label as string}
              title={label as string}
              type="button"
            >
              <Icon size={17} />
            </button>
          ))}
          <div className="grid size-9 place-items-center rounded-full bg-slate-100 text-sm font-medium text-slate-700">
            AB
          </div>
        </div>
      </header>

      <main className="grid min-h-0 grid-rows-[minmax(0,1fr)_280px] overflow-hidden lg:grid-cols-[288px_minmax(420px,1fr)_minmax(420px,0.92fr)] lg:grid-rows-none">
        <DocumentOutline
          onSelectSection={selectSection}
          sections={sections}
          selectedSectionId={sectionId}
        />
        <MarkdownEditor
          branchId={branch.name}
          documentId={documentId}
          markdown={markdown}
          onChange={handleMarkdownChange}
          onSave={saveMarkdown}
          saveStatus={saveStatus}
          sectionTitle={selectedSection?.title ?? "No section selected"}
        />
        <aside className="grid min-h-0 grid-rows-[minmax(0,1fr)] border-t border-[#dde3ea] bg-white lg:grid-rows-[minmax(360px,1fr)_260px] lg:border-l lg:border-t-0">
          <OfficePreview
            documentId={documentId}
            markdown={markdown}
            title={selectedSection?.title ?? title}
          />
          <div className="hidden min-h-0 grid-cols-1 overflow-auto border-t border-[#dde3ea] lg:grid lg:grid-cols-3">
            <AgentPanel onRunAgent={runAgentDiff} status={agentStatus} />
            <ReviewPanel
              onCreateTag={createTag}
              onApproveReview={approveReviewRequest}
              onMergeReview={mergeReview}
              onRequestReview={requestReview}
              status={reviewStatus}
            />
            <ImportComparePanel
              onAcceptImport={acceptImport}
              onUploadImport={uploadImport}
              selectedSectionTitle={selectedSection?.title ?? "No section selected"}
              status={importStatus}
            />
          </div>
        </aside>
      </main>

        <StatusBar
          branchId={branch.name}
          lockStatus={lockStatus}
          onAcquireLock={acquireLock}
          saveStatus={saveStatus}
      />
    </div>
  );
}
