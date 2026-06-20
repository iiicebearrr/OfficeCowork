import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkbenchShell } from "@/components/workbench/workbench-shell";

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
};

describe("WorkbenchShell", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders the primary workbench regions and acquires the draft section lock", async () => {
    const { calls } = mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    expect(screen.getByText("Document Outline")).toBeInTheDocument();
    expect(screen.getByLabelText("Markdown section editor")).toBeInTheDocument();
    expect(screen.getByText("OnlyOffice Preview")).toBeInTheDocument();
    expect(screen.getByText("Agent")).toBeInTheDocument();
    expect(screen.getByText("Review")).toBeInTheDocument();
    expect(screen.getByText("Import Compare")).toBeInTheDocument();
    expect(screen.getAllByText("Branch: draft").length).toBeGreaterThan(0);
    expect(screen.getByText("Save: current")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Lock: active")).toBeInTheDocument());
    expect(screen.getByText("Lock owner: dev-user")).toBeInTheDocument();

    const lockCall = calls.find((call) => call.url === "/api/locks");
    expect(lockCall).toBeDefined();
    expect(requestBody(lockCall as FetchCall)).toEqual({
      documentId: "doc_1",
      branchId: "branch_1",
      sectionId: "sec_1",
    });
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

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    fireEvent.click(screen.getByRole("button", { name: /commit checkpoint/i }));

    await waitFor(() => expect(screen.getByText("Save: saved_to_workspace")).toBeInTheDocument());
    expect(screen.getByText("Preview job: job_preview_1")).toBeInTheDocument();
    expect(screen.getByText("Checkpoint: abc1234")).toBeInTheDocument();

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

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    fireEvent.click(screen.getByRole("button", { name: "Scope" }));
    expect(screen.getByLabelText("Markdown section editor")).toHaveValue("# Scope\n\nServices scope.");

    fireEvent.change(screen.getByLabelText("Markdown section editor"), {
      target: { value: "# Scope\n\nUpdated scope." },
    });
    fireEvent.click(screen.getByRole("button", { name: /commit checkpoint/i }));

    await waitFor(() => expect(screen.getByText("Preview job: job_preview_2")).toBeInTheDocument());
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

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    fireEvent.click(screen.getByRole("button", { name: /commit checkpoint/i }));

    await waitFor(() => {
      expect(screen.getByText("Save error: Document manifest not found")).toBeInTheDocument();
    });
  });

  it("requests an agent section diff and renders the returned patch summary", async () => {
    const { calls } = mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url === "/api/agent/section-diff") {
        return jsonResponse({
          patch: {
            type: "replace_section",
            replacementMarkdown: "## 2. Agreement\n\n> Agent note: Add renewal guardrails\n",
          },
          diff: [
            { op: 0, text: "## 2. Agreement\n\n" },
            { op: 1, text: "> Agent note: Add renewal guardrails\n" },
          ],
        });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    fireEvent.change(screen.getByPlaceholderText("Ask a question..."), {
      target: { value: "Add renewal guardrails" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send agent instruction/i }));

    await waitFor(() => expect(screen.getByText("Agent patch: replace_section")).toBeInTheDocument());
    expect(screen.getByText("Diff additions: 1")).toBeInTheDocument();
    expect(screen.getByText(/Agent note: Add renewal guardrails/)).toBeInTheDocument();

    const agentCall = calls.find((call) => call.url === "/api/agent/section-diff");
    expect(agentCall).toBeDefined();
    expect(requestBody(agentCall as FetchCall)).toMatchObject({
      documentId: "doc_1",
      branchId: "branch_1",
      sectionId: "sec_1",
      instruction: "Add renewal guardrails",
    });
  });

  it("requests review, approves it, and sends the returned review id when merging", async () => {
    const { calls } = mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url === "/api/documents/doc_1/review") {
        return jsonResponse({ reviewId: "review_1", status: "open" });
      }

      if (url === "/api/documents/doc_1/review/review_1/approve") {
        return jsonResponse({ reviewId: "review_1", status: "approved" });
      }

      if (url === "/api/documents/doc_1/merge") {
        return jsonResponse({ mergeJobId: "job_merge_1" });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    fireEvent.click(screen.getByRole("button", { name: /request review/i }));

    await waitFor(() => expect(screen.getByText("Review ID: review_1")).toBeInTheDocument());
    expect(screen.getByText("Review status: open")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /approve review/i }));
    await waitFor(() => expect(screen.getByText("Review status: approved")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /merge review/i }));

    await waitFor(() => expect(screen.getByText("Merge job: job_merge_1")).toBeInTheDocument());

    const mergeCall = calls.find((call) => call.url === "/api/documents/doc_1/merge");
    expect(mergeCall).toBeDefined();
    expect(requestBody(mergeCall as FetchCall)).toMatchObject({
      branchId: "branch_1",
      reviewId: "review_1",
    });
  });

  it("uploads an import file before accepting selected sections", async () => {
    const { calls } = mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url === "/api/documents/doc_1/import") {
        return jsonResponse({ importId: "import_1", jobId: "job_import_1" });
      }

      if (url === "/api/imports/import_1/accept") {
        return jsonResponse({ jobId: "job_compare_1" });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell {...workbenchProps} />);

    fireEvent.change(screen.getByLabelText(/upload docx/i), {
      target: {
        files: [
          new File(["docx"], "contract.docx", {
            type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          }),
        ],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /upload for compare/i }));

    await waitFor(() => expect(screen.getByText("Import job: job_import_1")).toBeInTheDocument());
    expect(screen.getByText("Import ID: import_1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /accept selected sections/i }));

    await waitFor(() => expect(screen.getByText("Import job: job_compare_1")).toBeInTheDocument());

    expect(calls.some((call) => call.url === "/api/documents/doc_1/import")).toBe(true);

    const acceptCall = calls.find((call) => call.url === "/api/imports/import_1/accept");
    expect(acceptCall).toBeDefined();
    expect(requestBody(acceptCall as FetchCall)).toEqual({
      acceptedSectionIds: ["sec_1"],
    });
  });
});
