import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppShell } from "@/components/app-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/documents",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
});

describe("AppShell", () => {
  it("renders product navigation in Chinese by default", () => {
    render(
      <AppShell
        title="Documents"
        description="Manage documents"
        user={{ id: "u1", email: "li.ming@example.test", name: "李明" }}
      >
        <div>Body</div>
      </AppShell>,
    );

    expect(screen.getByRole("link", { name: "文档" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "任务" })).toHaveAttribute("href", "/tasks");
    expect(screen.queryByRole("link", { name: "用户与团队" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "智能体" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "审计" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /李明/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "文档" })).toBeInTheDocument();
    expect(screen.getByText("Manage documents")).toBeInTheDocument();
  });

  it("supports English navigation when requested", () => {
    render(
      <AppShell
        locale="en"
        title="Documents"
        description="Manage documents"
        user={{ id: "u1", email: "li.ming@example.test", name: "Li Ming" }}
      >
        <div>Body</div>
      </AppShell>,
    );

    expect(screen.getByRole("link", { name: "Documents" })).toHaveAttribute("href", "/?lang=en");
    expect(screen.getByRole("link", { name: "Tasks" })).toHaveAttribute("href", "/tasks?lang=en");
    expect(screen.queryByRole("link", { name: "Users & Teams" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Agents" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Audit" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Li Ming/ })).toBeInTheDocument();
  });
});
