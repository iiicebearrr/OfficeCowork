import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkbenchShell } from "@/components/workbench/workbench-shell";
import { getUiCopy } from "@/src/lib/ui/i18n";

interface FetchCall {
  url: string;
  init?: RequestInit;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function requestBody(call: FetchCall) {
  return JSON.parse(String(call.init?.body ?? "{}")) as Record<string, unknown>;
}

function mockWorkbenchFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
) {
  const calls: FetchCall[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

    calls.push({ url, init });
    return handler(url, init);
  });

  vi.stubGlobal("fetch", fetchMock);
  return { calls, fetchMock };
}

function lockResponse() {
  return jsonResponse({
    lock: {
      documentId: "doc_1",
      branchId: "branch_1",
      sectionId: "sec_1",
      userId: "dev-user",
      status: "active",
      expiresAt: "2026-06-20T00:00:45.000Z",
    },
  });
}

const workbenchProps = {
  copy: getUiCopy("zh-CN").workbench,
  locale: "zh-CN" as const,
  documentId: "doc_1",
  title: "Real Contract",
  branch: {
    id: "branch_1",
    name: "draft",
  },
  selectedSectionId: "sec_1",
  sections: [
    {
      id: "sec_1",
      title: "Intro",
      level: 1,
      titlePath: ["Intro"],
      markdown: "# Intro\n\nInitial terms.",
    },
    {
      id: "sec_2",
      title: "Scope",
      level: 1,
      titlePath: ["Scope"],
      markdown: "# Scope\n\nServices scope.",
    },
  ],
  branches: [
    {
      id: "branch_1",
      name: "draft",
      owner: {
        id: "user_1",
        name: "Li Ming",
        email: "li@example.com",
      },
      status: "active",
      headCommit: "abc123",
      baseCommit: "base123",
      createdAt: "2026-06-19T08:00:00.000Z",
      updatedAt: "2026-06-20T08:00:00.000Z",
    },
    {
      id: "branch_2",
      name: "legal-review",
      owner: {
        id: "user_2",
        name: "Reviewer",
        email: "reviewer@example.com",
      },
      status: "review",
      headCommit: "def456",
      baseCommit: "base123",
      createdAt: "2026-06-18T08:00:00.000Z",
      updatedAt: "2026-06-20T07:00:00.000Z",
    },
  ],
};

describe("WorkbenchShell", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class ResizeObserver {
      disconnect() {}
      observe() {}
      unobserve() {}
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("defaults to the current document three-pane workbench and acquires the draft section lock", async () => {
    const { calls } = mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url.startsWith("/api/documents/doc_1/preview-config")) {
        return jsonResponse({
          documentType: "word",
          document: {
            fileType: "docx",
            key: "doc_1",
            title: "Real Contract.docx",
            url: "/snapshots/doc_1.docx",
            permissions: {
              edit: false,
              download: true,
              print: true,
            },
          },
          editorConfig: {
            mode: "view",
          },
        });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    expect(screen.getByRole("button", { name: "当前工作文档" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("当前工作文档")).not.toBeInTheDocument();
    expect(screen.getByText("目录")).toBeInTheDocument();
    expect(screen.getByLabelText("Markdown section editor")).toBeInTheDocument();
    expect(screen.getByText("OnlyOffice 预览")).toBeInTheDocument();
    expect(screen.queryByText("Agent")).not.toBeInTheDocument();
    expect(screen.queryByText("Review")).not.toBeInTheDocument();
    expect(screen.queryByText("Import Compare")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("搜索")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("通知")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("协作者")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("权限")).not.toBeInTheDocument();
    expect(screen.getAllByText(`${workbenchProps.copy.branch}: draft`).length).toBeGreaterThan(0);
    expect(screen.getByText("同步: 已同步")).toBeInTheDocument();
    expect(screen.getByText("保存: 无未提交更改")).toBeInTheDocument();
    expect(screen.getByText("当前版本: draft")).toBeInTheDocument();

    await waitFor(() => expect(calls.find((call) => call.url === "/api/locks")).toBeDefined());
    expect(screen.queryByText("锁: 生效")).not.toBeInTheDocument();
    expect(screen.queryByText("锁定人: dev-user")).not.toBeInTheDocument();

    const lockCall = calls.find((call) => call.url === "/api/locks");
    expect(lockCall).toBeDefined();
    expect(requestBody(lockCall as FetchCall)).toEqual({
      documentId: "doc_1",
      branchId: "branch_1",
      sectionId: "sec_1",
    });
  });

  it("renders the focused workbench shell in English when lang=en is selected", async () => {
    mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url.startsWith("/api/documents/doc_1/preview-config")) {
        return jsonResponse({
          documentType: "word",
          document: {
            fileType: "docx",
            key: "doc_1",
            title: "Real Contract.docx",
            url: "/snapshots/doc_1.docx",
            permissions: {
              edit: false,
              download: true,
              print: true,
            },
          },
          editorConfig: {
            mode: "view",
          },
        });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    const englishCopy = getUiCopy("en").workbench;

    render(
      <WorkbenchShell
        {...workbenchProps}
        copy={englishCopy}
        locale="en"
      />,
    );

    expect(screen.getByRole("button", { name: "Current document" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Document Outline")).toBeInTheDocument();
    expect(screen.getByText("OnlyOffice Preview")).toBeInTheDocument();
    expect(screen.getAllByText(`${englishCopy.branch}: draft`).length).toBeGreaterThan(0);
    expect(screen.getByText("Sync: Synced")).toBeInTheDocument();
    expect(screen.getByText("Save: No uncommitted changes")).toBeInTheDocument();
    expect(screen.getAllByText("Version: draft").length).toBeGreaterThan(0);
  });

  it("switches to branch mode and shows a branch list with right-side preview details", async () => {
    mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    fireEvent.click(screen.getByRole("button", { name: workbenchProps.copy.branches }));

    expect(screen.getByRole("button", { name: workbenchProps.copy.branches })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: workbenchProps.copy.branchList })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /draft/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getAllByText(workbenchProps.copy.currentBranch).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "draft" })).toBeInTheDocument();
    expect(screen.getByText("Li Ming")).toBeInTheDocument();
    expect(screen.getByText("Head commit")).toBeInTheDocument();
    expect(screen.getAllByText("abc123").length).toBeGreaterThan(0);
    expect(screen.getByText("Intro")).toBeInTheDocument();
    expect(screen.getByText("Scope")).toBeInTheDocument();
    expect(screen.queryByLabelText("Markdown section editor")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /legal-review/ }));

    expect(screen.getByRole("heading", { name: "legal-review" })).toBeInTheDocument();
    expect(screen.getByText("Reviewer")).toBeInTheDocument();
    expect(screen.getAllByText("def456").length).toBeGreaterThan(0);
  });

  it("saves markdown to the autosave API with the draft branch", async () => {
    const { calls } = mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url === "/api/documents/doc_1/autosave") {
        return jsonResponse({
          saveState: "saved_to_workspace",
          previewJobId: "job_preview_1",
          checkpointCommit: "abc1234",
        });
      }

      if (url.startsWith("/api/documents/doc_1/preview-config")) {
        return jsonResponse({
          documentType: "word",
          document: {
            fileType: "docx",
            key: "doc_1",
            title: "Real Contract.docx",
            url: "/snapshots/doc_1.docx",
            permissions: {
              edit: false,
              download: true,
              print: true,
            },
          },
          editorConfig: {
            mode: "view",
          },
        });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => expect(screen.getByText("保存: 无未提交更改")).toBeInTheDocument());
    expect(screen.getByText("预览任务: job_preview_1")).toBeInTheDocument();
    expect(screen.getByText(`${workbenchProps.copy.checkpoint}: abc1234`)).toBeInTheDocument();

    const autosaveCall = calls.find((call) => call.url === "/api/documents/doc_1/autosave");
    expect(autosaveCall).toBeDefined();
    expect(requestBody(autosaveCall as FetchCall)).toMatchObject({
      branchId: "branch_1",
      sectionId: "sec_1",
    });
    expect(requestBody(autosaveCall as FetchCall).markdown).toEqual(
      expect.stringContaining("# Intro"),
    );
  });

  it("switches sections and saves the selected section markdown", async () => {
    const { calls } = mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url === "/api/documents/doc_1/autosave") {
        return jsonResponse({
          saveState: "saved_to_workspace",
          previewJobId: "job_preview_2",
          checkpointCommit: "def5678",
        });
      }

      if (url.startsWith("/api/documents/doc_1/preview-config")) {
        return jsonResponse({
          documentType: "word",
          document: {
            fileType: "docx",
            key: "doc_1",
            title: "Real Contract.docx",
            url: "/snapshots/doc_1.docx",
            permissions: {
              edit: false,
              download: true,
              print: true,
            },
          },
          editorConfig: {
            mode: "view",
          },
        });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Scope" }));
    expect(screen.getByLabelText("Markdown section editor")).toHaveValue("# Scope\n\nServices scope.");

    fireEvent.change(screen.getByLabelText("Markdown section editor"), {
      target: { value: "# Scope\n\nUpdated scope." },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => expect(screen.getByText("预览任务: job_preview_2")).toBeInTheDocument());
    const autosaveCall = calls.findLast((call) => call.url === "/api/documents/doc_1/autosave");
    expect(autosaveCall).toBeDefined();
    expect(requestBody(autosaveCall as FetchCall)).toMatchObject({
      branchId: "branch_1",
      sectionId: "sec_2",
      markdown: "# Scope\n\nUpdated scope.",
    });
  });

  it("renders autosave API errors without breaking the workbench", async () => {
    mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url === "/api/documents/doc_1/autosave") {
        return jsonResponse({ error: "Document manifest not found" }, 404);
      }

      if (url.startsWith("/api/documents/doc_1/preview-config")) {
        return jsonResponse({
          documentType: "word",
          document: {
            fileType: "docx",
            key: "doc_1",
            title: "Real Contract.docx",
            url: "/snapshots/doc_1.docx",
            permissions: {
              edit: false,
              download: true,
              print: true,
            },
          },
          editorConfig: {
            mode: "view",
          },
        });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => {
      expect(screen.getByText("保存错误: Document manifest not found")).toBeInTheDocument();
    });
  });

  it("defaults autosave on and keeps the outline title in sync with the first markdown heading", async () => {
    vi.useFakeTimers();
    const { calls } = mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url === "/api/documents/doc_1/autosave") {
        return jsonResponse({
          saveState: "saved_to_workspace",
          previewJobId: "job_autosave_1",
          checkpointCommit: "auto123",
        });
      }

      if (url.startsWith("/api/documents/doc_1/preview-config")) {
        return jsonResponse({
          documentType: "word",
          document: {
            fileType: "docx",
            key: "doc_1",
            title: "Real Contract.docx",
            url: "/snapshots/doc_1.docx",
            permissions: {
              edit: false,
              download: true,
              print: true,
            },
          },
          editorConfig: {
            mode: "view",
          },
        });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    expect(screen.getByRole("button", { name: "自动保存: 开" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.change(screen.getByLabelText("Markdown section editor"), {
      target: { value: "## Updated Intro\n\nInitial terms.\n\n### Review notes" },
    });

    expect(screen.getByRole("button", { name: "Updated Intro" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review notes" })).toBeInTheDocument();
    expect(screen.getByText("当前版本: draft *")).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(900);
    });

    expect(screen.getByText("预览任务: job_autosave_1")).toBeInTheDocument();
    const autosaveCall = calls.findLast((call) => call.url === "/api/documents/doc_1/autosave");
    expect(autosaveCall).toBeDefined();
    expect(requestBody(autosaveCall as FetchCall)).toMatchObject({
      branchId: "branch_1",
      sectionId: "sec_1",
      markdown: "## Updated Intro\n\nInitial terms.\n\n### Review notes",
    });
    expect(screen.getByText("当前版本: draft")).toBeInTheDocument();
  });

  it("switches markdown between edit and preview modes", async () => {
    mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url.startsWith("/api/documents/doc_1/preview-config")) {
        return jsonResponse({
          documentType: "word",
          document: {
            fileType: "docx",
            key: "doc_1",
            title: "Real Contract.docx",
            url: "/snapshots/doc_1.docx",
            permissions: {
              edit: false,
              download: true,
              print: true,
            },
          },
          editorConfig: {
            mode: "view",
          },
        });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    fireEvent.change(screen.getByLabelText("Markdown section editor"), {
      target: { value: "# Preview Title\n\n- First item\n- Second item" },
    });
    fireEvent.click(screen.getByRole("tab", { name: /预览/ }));

    expect(screen.queryByLabelText("Markdown section editor")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Markdown 预览")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Preview Title" })).toBeInTheDocument();
    expect(screen.getByText("First item")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /编辑/ }));

    expect(screen.getByLabelText("Markdown section editor")).toHaveValue("# Preview Title\n\n- First item\n- Second item");
  });

  it("can disable autosave while keeping Ctrl+S as a manual save shortcut", async () => {
    vi.useFakeTimers();
    const { calls } = mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url === "/api/documents/doc_1/autosave") {
        return jsonResponse({
          saveState: "saved_to_workspace",
          previewJobId: "job_shortcut_1",
          checkpointCommit: "shortcut123",
        });
      }

      if (url.startsWith("/api/documents/doc_1/preview-config")) {
        return jsonResponse({
          documentType: "word",
          document: {
            fileType: "docx",
            key: "doc_1",
            title: "Real Contract.docx",
            url: "/snapshots/doc_1.docx",
            permissions: {
              edit: false,
              download: true,
              print: true,
            },
          },
          editorConfig: {
            mode: "view",
          },
        });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    fireEvent.click(screen.getByRole("button", { name: "自动保存: 开" }));
    expect(screen.getByRole("button", { name: "自动保存: 关" })).toHaveAttribute("aria-pressed", "false");

    fireEvent.change(screen.getByLabelText("Markdown section editor"), {
      target: { value: "# Intro\n\nManual shortcut save." },
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(calls.filter((call) => call.url === "/api/documents/doc_1/autosave")).toHaveLength(0);

    vi.useRealTimers();
    await act(async () => {
      fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    });

    await waitFor(() => expect(screen.getByText("预览任务: job_shortcut_1")).toBeInTheDocument());
    const autosaveCall = calls.findLast((call) => call.url === "/api/documents/doc_1/autosave");
    expect(autosaveCall).toBeDefined();
    expect(requestBody(autosaveCall as FetchCall)).toMatchObject({
      branchId: "branch_1",
      sectionId: "sec_1",
      markdown: "# Intro\n\nManual shortcut save.",
    });
  });
});
