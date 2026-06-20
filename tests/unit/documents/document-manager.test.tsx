import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DocumentManager } from "@/components/documents/document-manager";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { DocumentDirectory } from "@/src/lib/documents/folders";

const router = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

const directory: DocumentDirectory = {
  folders: [
    {
      id: "folder_1",
      name: "Contracts",
      parentId: null,
      documentCount: 1,
      childCount: 0,
      sortOrder: 0,
      createdAt: "2026-06-20T00:00:00.000Z",
      updatedAt: "2026-06-20T00:00:00.000Z",
    },
  ],
  documents: [
    {
      id: "doc_1",
      title: "Master Agreement",
      folderId: "folder_1",
      folderName: "Contracts",
      createdAt: "2026-06-19T00:00:00.000Z",
      updatedAt: "2026-06-20T00:00:00.000Z",
      sectionCount: 4,
      wordCount: 1280,
      sortOrder: 0,
      preview: {
        branchName: "draft",
        text: "Only approved reviewers may edit contract sections. Payment terms and renewal obligations are summarized for quick review.",
        isEmpty: false,
      },
      editableBranch: {
        id: "branch_1",
        name: "draft",
        status: "active",
      },
    },
    {
      id: "doc_2",
      title: "Security Policy",
      folderId: null,
      folderName: null,
      createdAt: "2026-06-18T00:00:00.000Z",
      updatedAt: "2026-06-18T00:00:00.000Z",
      sectionCount: 2,
      wordCount: 420,
      sortOrder: 0,
      preview: {
        branchName: null,
        text: "Security policy summary with access controls and audit requirements.",
        isEmpty: false,
      },
      editableBranch: null,
    },
  ],
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderDocumentManager() {
  return render(
    <TooltipProvider>
      <DocumentManager directory={directory} locale="zh-CN" />
    </TooltipProvider>,
  );
}

describe("DocumentManager", () => {
  afterEach(() => {
    cleanup();
    router.push.mockReset();
    router.refresh.mockReset();
    vi.unstubAllGlobals();
  });

  it("renders a searchable file tree and document preview", () => {
    renderDocumentManager();

    expect(screen.getByRole("tree", { name: "文件树" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Contracts/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Master Agreement/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Master Agreement" })).toBeInTheDocument();
    expect(screen.getAllByText("draft").length).toBeGreaterThan(0);
    expect(screen.getByText("1,280")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText(/Only approved reviewers may edit contract sections/)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("搜索文件和文件夹"), {
      target: { value: "security" },
    });

    expect(screen.queryByRole("button", { name: /Master Agreement/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Security Policy/ })).toBeInTheDocument();
  });

  it("creates folders and documents through real API boundaries", async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const path = typeof url === "string" ? url : url.toString();
      if (path === "/api/document-folders") {
        return jsonResponse({
          folder: {
            id: "folder_2",
            name: "Renewals",
            parentId: "folder_1",
          },
        }, 201);
      }
      if (path === "/api/documents") {
        return jsonResponse({
          documentId: "doc_3",
          workbenchUrl: "/documents/doc_3/workbench",
        }, 201);
      }
      return jsonResponse({ error: `Unexpected ${path}` }, 500);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderDocumentManager();

    const folder = screen.getByRole("button", { name: /Contracts/ });
    fireEvent.contextMenu(folder);
    fireEvent.click(await screen.findByRole("menuitem", { name: "在文件夹下添加文件夹" }));
    fireEvent.change(screen.getByLabelText("文件夹名称"), {
      target: { value: "Renewals" },
    });
    fireEvent.click(screen.getByRole("button", { name: "创建文件夹" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/document-folders", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ name: "Renewals", parentId: "folder_1" }),
    })));
    expect(await screen.findByRole("button", { name: "Renewals 0" })).toBeInTheDocument();

    fireEvent.contextMenu(folder);
    fireEvent.click(await screen.findByRole("menuitem", { name: "在文件夹下添加文档" }));
    fireEvent.change(screen.getByLabelText("标题"), {
      target: { value: "Renewal Addendum" },
    });
    fireEvent.change(screen.getByLabelText("初始 Markdown"), {
      target: { value: "# Renewal\n\nTerms." },
    });
    fireEvent.click(screen.getByRole("button", { name: "创建并打开" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/documents", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        title: "Renewal Addendum",
        markdown: "# Renewal\n\nTerms.",
        folderId: "folder_1",
      }),
    })));
    expect(router.push).toHaveBeenCalledWith("/documents/doc_3/workbench");
  });

  it("asks for confirmation before moving documents by dropping them onto folders", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({}, 200));
    vi.stubGlobal("fetch", fetchMock);
    renderDocumentManager();

    const rootDocument = screen.getByRole("button", { name: /Security Policy/ });
    const folder = screen.getByRole("button", { name: /Contracts/ });
    const dataTransfer = {
      effectAllowed: "",
      dropEffect: "",
      data: "",
      setData(_type: string, value: string) {
        this.data = value;
      },
      getData() {
        return this.data;
      },
    };

    fireEvent.dragStart(rootDocument, { dataTransfer });
    fireEvent.dragOver(folder, { dataTransfer });
    fireEvent.drop(folder, { dataTransfer });

    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "确认移动" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/documents/doc_2/folder", expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ folderId: "folder_1", sortOrder: 1000 }),
    })));
  });

  it("asks for confirmation before moving a document to trash", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({
      document: {
        id: "doc_1",
        deletedAt: "2026-06-20T00:00:00.000Z",
        trashExpiresAt: "2026-06-27T00:00:00.000Z",
      },
    }, 200));
    vi.stubGlobal("fetch", fetchMock);
    renderDocumentManager();

    fireEvent.contextMenu(screen.getByRole("button", { name: /Master Agreement/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "移到回收站" }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(await screen.findByText("文档会从目录中移除，7 天后可清理。")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "移到回收站" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/documents/doc_1", expect.objectContaining({
      method: "DELETE",
    })));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Master Agreement/ })).not.toBeInTheDocument());
  });
});
