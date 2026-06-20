import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listRecentJobsMock = vi.hoisted(() => vi.fn());
const requireSessionUserMock = vi.hoisted(() => vi.fn());

vi.mock("@/src/lib/jobs/queue", () => ({
  listRecentJobs: listRecentJobsMock,
}));

vi.mock("@/src/lib/auth/session", () => ({
  requireSessionUser: requireSessionUserMock,
}));

vi.mock("@/src/lib/jobs/manual-runner", () => ({
  runJobById: vi.fn(),
}));

vi.mock("@/components/app-shell", () => ({
  AppShell: ({
    children,
    description,
    locale,
    title,
    user,
  }: {
    children: ReactNode;
    description?: string;
    locale?: string;
    title: string;
    user?: { id: string; email: string; name: string };
  }) => (
    <main data-locale={locale} data-user={user?.id}>
      <h1>{title}</h1>
      {description ? <p>{description}</p> : null}
      {user ? <span>{user.name}</span> : null}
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
    requireSessionUserMock.mockReset();
    requireSessionUserMock.mockResolvedValue({
      id: "dev-user-admin",
      email: "admin@officecowork.local",
      name: "OfficeCowork Admin",
    });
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

  it("renders authenticated real job rows on /tasks with Chinese copy by default", async () => {
    const { default: TaskQueuePage } = await import("@/app/tasks/page");

    render(await TaskQueuePage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole("heading", { name: "Task Queue" })).toBeInTheDocument();
    expect(screen.getByText("OfficeCowork Admin")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "任务" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "状态" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "文档" })).toBeInTheDocument();
    expect(screen.getByText("preview_build")).toBeInTheDocument();
    expect(screen.getByText("checkpoint_create")).toBeInTheDocument();
    expect(screen.getByText("Proposal.docx")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "运行" })).toBeInTheDocument();
    expect(requireSessionUserMock).toHaveBeenCalledWith();
    expect(listRecentJobsMock).toHaveBeenCalledWith();
  });

  it("supports English task queue copy when requested", async () => {
    const { default: TaskQueuePage } = await import("@/app/tasks/page");

    render(await TaskQueuePage({ searchParams: Promise.resolve({ lang: "en" }) }));

    expect(screen.getByRole("columnheader", { name: "Job" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Status" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run" })).toBeInTheDocument();
  });

  it("keeps /admin/tasks reachable through the same task queue view", async () => {
    const { default: AdminTaskQueuePage } = await import("@/app/admin/tasks/page");

    render(await AdminTaskQueuePage({ searchParams: Promise.resolve({ lang: "en" }) }));

    expect(screen.getByRole("heading", { name: "Task Queue" })).toBeInTheDocument();
    expect(screen.getByText("preview_build")).toBeInTheDocument();
    expect(screen.getByText("Proposal.docx")).toBeInTheDocument();
  });
});
