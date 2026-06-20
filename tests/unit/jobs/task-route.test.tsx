import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listRecentJobsMock = vi.hoisted(() => vi.fn());

vi.mock("@/src/lib/jobs/queue", () => ({
  listRecentJobs: listRecentJobsMock,
}));

vi.mock("@/src/lib/jobs/manual-runner", () => ({
  runJobById: vi.fn(),
}));

vi.mock("@/components/app-shell", () => ({
  AppShell: ({
    children,
    description,
    title,
  }: {
    children: ReactNode;
    description?: string;
    title: string;
  }) => (
    <main>
      <h1>{title}</h1>
      {description ? <p>{description}</p> : null}
      {children}
    </main>
  ),
}));

describe("task queue product route", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    listRecentJobsMock.mockReset();
    listRecentJobsMock.mockResolvedValue([
      {
        id: "job_preview_1",
        type: "preview_build",
        status: "queued",
        attempts: 0,
        payload: { branchId: "branch_1" },
        result: null,
        error: null,
        documentTitle: "Proposal.docx",
        createdAt: "2026-06-20T00:00:00.000Z",
        updatedAt: "2026-06-20T00:01:00.000Z",
        startedAt: null,
        finishedAt: null,
      },
      {
        id: "job_checkpoint_1",
        type: "checkpoint_create",
        status: "succeeded",
        attempts: 1,
        payload: { documentId: "doc_1" },
        result: { checkpointId: "checkpoint_1" },
        error: null,
        documentTitle: "Minutes.docx",
        createdAt: "2026-06-20T00:02:00.000Z",
        updatedAt: "2026-06-20T00:03:00.000Z",
        startedAt: "2026-06-20T00:02:10.000Z",
        finishedAt: "2026-06-20T00:03:00.000Z",
      },
    ]);
  });

  it("renders real job rows on /tasks", async () => {
    const { default: TaskQueuePage } = await import("@/app/tasks/page");

    render(await TaskQueuePage());

    expect(screen.getByRole("heading", { name: "Task Queue" })).toBeInTheDocument();
    expect(screen.getByText("preview_build")).toBeInTheDocument();
    expect(screen.getByText("checkpoint_create")).toBeInTheDocument();
    expect(screen.getByText("Proposal.docx")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run" })).toBeInTheDocument();
    expect(listRecentJobsMock).toHaveBeenCalledWith();
  });

  it("keeps /admin/tasks reachable through the same task queue view", async () => {
    const { default: AdminTaskQueuePage } = await import("@/app/admin/tasks/page");

    render(await AdminTaskQueuePage());

    expect(screen.getByRole("heading", { name: "Task Queue" })).toBeInTheDocument();
    expect(screen.getByText("preview_build")).toBeInTheDocument();
    expect(screen.getByText("Proposal.docx")).toBeInTheDocument();
  });
});
