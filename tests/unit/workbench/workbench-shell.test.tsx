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
      documentId: "demo",
      branchId: "draft",
      sectionId: "sec_2_1",
      userId: "dev-user",
      status: "active",
      expiresAt: "2026-06-20T00:00:45.000Z",
    },
  });
}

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

    render(<WorkbenchShell documentId="demo" />);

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
      documentId: "demo",
      branchId: "draft",
      sectionId: "sec_2_1",
    });
  });

  it("saves markdown to the autosave API with the draft branch", async () => {
    const { calls } = mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url === "/api/documents/demo/autosave") {
        return jsonResponse({
          saveState: "saved_to_workspace",
          previewJobId: "job_preview_1",
          checkpointCommit: "abc1234",
        });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell documentId="demo" />);

    fireEvent.click(screen.getByRole("button", { name: /commit checkpoint/i }));

    await waitFor(() => expect(screen.getByText("Save: saved_to_workspace")).toBeInTheDocument());
    expect(screen.getByText("Preview job: job_preview_1")).toBeInTheDocument();
    expect(screen.getByText("Checkpoint: abc1234")).toBeInTheDocument();

    const autosaveCall = calls.find((call) => call.url === "/api/documents/demo/autosave");
    expect(autosaveCall).toBeDefined();
    expect(requestBody(autosaveCall as FetchCall)).toMatchObject({
      branchId: "draft",
      sectionId: "sec_2_1",
    });
    expect(requestBody(autosaveCall as FetchCall).markdown).toEqual(
      expect.stringContaining("## 2. Agreement"),
    );
  });

  it("renders autosave API errors without breaking the workbench", async () => {
    mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url === "/api/documents/demo/autosave") {
        return jsonResponse({ error: "Document manifest not found" }, 404);
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell documentId="demo" />);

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

    render(<WorkbenchShell documentId="demo" />);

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
      documentId: "demo",
      branchId: "draft",
      sectionId: "sec_2_1",
      instruction: "Add renewal guardrails",
    });
  });

  it("requests review and sends the returned review id when merging", async () => {
    const { calls } = mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url === "/api/documents/demo/review") {
        return jsonResponse({ reviewId: "review_1", status: "open" });
      }

      if (url === "/api/documents/demo/merge") {
        return jsonResponse({ error: "approval_required" }, 409);
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell documentId="demo" />);

    fireEvent.click(screen.getByRole("button", { name: /request review/i }));

    await waitFor(() => expect(screen.getByText("Review ID: review_1")).toBeInTheDocument());
    expect(screen.getByText("Review status: open")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /merge review/i }));

    await waitFor(() => expect(screen.getByText("Merge error: approval_required")).toBeInTheDocument());

    const mergeCall = calls.find((call) => call.url === "/api/documents/demo/merge");
    expect(mergeCall).toBeDefined();
    expect(requestBody(mergeCall as FetchCall)).toMatchObject({
      branchId: "draft",
      reviewId: "review_1",
    });
  });

  it("accepts selected import sections and renders the compare job id", async () => {
    const { calls } = mockWorkbenchFetch((url) => {
      if (url === "/api/locks") {
        return lockResponse();
      }

      if (url === "/api/imports/demo/accept") {
        return jsonResponse({ jobId: "job_compare_1" });
      }

      return jsonResponse({ error: `Unexpected request to ${url}` }, 500);
    });

    render(<WorkbenchShell documentId="demo" />);

    fireEvent.click(screen.getByRole("button", { name: /accept selected sections/i }));

    await waitFor(() => expect(screen.getByText("Import job: job_compare_1")).toBeInTheDocument());

    const acceptCall = calls.find((call) => call.url === "/api/imports/demo/accept");
    expect(acceptCall).toBeDefined();
    expect(requestBody(acceptCall as FetchCall)).toEqual({
      acceptedSectionIds: ["sec_2_1"],
    });
  });
});
