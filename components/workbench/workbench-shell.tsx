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

const branchId = "draft";
const sectionId = "sec_2_1";

const initialMarkdown = `## 2. Agreement

### 2.1 Term

This Agreement shall commence on the **Effective Date** and shall continue for an initial term of **twelve (12) months** (the "**Initial Term**"), unless earlier terminated in accordance with Section 2.3.

The term may be extended for successive renewal periods of **twelve (12) months** each, upon mutual written agreement of the parties.

> Renewal is not automatic and is subject to mutual agreement and applicable pricing.

### 2.2 Renewal

Either party may request renewal no later than **thirty (30) days** prior to the end of the then-current term.
`;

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
  mergeState: "idle" | "loading" | "success" | "error";
  mergeError?: string;
  mergeJobId?: string;
}

export interface ImportStatus {
  state: "idle" | "loading" | "success" | "error";
  error?: string;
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

interface ImportAcceptResponse {
  jobId?: string;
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

export function WorkbenchShell({ documentId }: { documentId: string }) {
  const [markdown, setMarkdown] = useState(initialMarkdown);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ state: "current" });
  const [lockStatus, setLockStatus] = useState<LockStatus>({ state: "idle" });
  const [agentStatus, setAgentStatus] = useState<AgentStatus>({ state: "idle" });
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>({
    state: "idle",
    mergeState: "idle",
  });
  const [importStatus, setImportStatus] = useState<ImportStatus>({ state: "idle" });

  const documentPath = useMemo(() => encodeURIComponent(documentId), [documentId]);

  const acquireLock = useCallback(async () => {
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
  }, [documentId]);

  useEffect(() => {
    void acquireLock();
  }, [acquireLock]);

  const handleMarkdownChange = useCallback((value: string) => {
    setMarkdown(value);
    setSaveStatus((current) => ({
      ...current,
      state: "dirty",
      error: undefined,
    }));
  }, []);

  const saveMarkdown = useCallback(async () => {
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
  }, [documentPath, markdown]);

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
  }, [documentId, markdown]);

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
  }, [documentPath]);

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
  }, [documentPath, reviewStatus.reviewId]);

  const acceptImport = useCallback(async () => {
    setImportStatus({ state: "loading" });

    try {
      const result = await postJson<ImportAcceptResponse>("/api/imports/demo/accept", {
        acceptedSectionIds: [sectionId],
      });

      setImportStatus({
        state: "success",
        jobId: result.jobId,
      });
    } catch (error) {
      setImportStatus({
        state: "error",
        error: errorMessage(error),
      });
    }
  }, []);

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
            <h1 className="truncate text-lg font-semibold">Policy Contract</h1>
            <Star className="text-slate-300" size={17} />
            <div className="ml-3 flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm">
              <GitBranch size={15} className="text-slate-500" />
              <span>Branch: {branchId}</span>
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
        <DocumentOutline />
        <MarkdownEditor
          branchId={branchId}
          documentId={documentId}
          markdown={markdown}
          onChange={handleMarkdownChange}
          onSave={saveMarkdown}
          saveStatus={saveStatus}
        />
        <aside className="grid min-h-0 grid-rows-[minmax(0,1fr)] border-t border-[#dde3ea] bg-white lg:grid-rows-[minmax(360px,1fr)_260px] lg:border-l lg:border-t-0">
          <OfficePreview documentId={documentId} />
          <div className="hidden min-h-0 grid-cols-1 overflow-auto border-t border-[#dde3ea] lg:grid lg:grid-cols-3">
            <AgentPanel onRunAgent={runAgentDiff} status={agentStatus} />
            <ReviewPanel
              onMergeReview={mergeReview}
              onRequestReview={requestReview}
              status={reviewStatus}
            />
            <ImportComparePanel onAcceptImport={acceptImport} status={importStatus} />
          </div>
        </aside>
      </main>

      <StatusBar
        branchId={branchId}
        lockStatus={lockStatus}
        onAcquireLock={acquireLock}
        saveStatus={saveStatus}
      />
    </div>
  );
}
