import { describe, expect, it, vi, beforeEach } from "vitest";
import { POST } from "@/app/api/documents/route";
import { createDocumentFromMarkdown } from "@/src/lib/documents/service";

vi.mock("@/src/lib/auth/dev-session", () => ({
  getDevUserId: vi.fn(async () => "user_1"),
}));

vi.mock("@/src/lib/documents/service", () => ({
  createDocumentFromMarkdown: vi.fn(async () => ({
    document: {
      id: "doc_created",
      title: "Real Contract",
      repoPath: "/tmp/doc_created",
    },
    editBranch: {
      id: "branch_created",
      name: "draft",
    },
  })),
}));

const mockedCreateDocumentFromMarkdown = vi.mocked(createDocumentFromMarkdown);

function request(body: unknown) {
  return new Request("http://localhost/api/documents", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("POST /api/documents", () => {
  beforeEach(() => {
    mockedCreateDocumentFromMarkdown.mockClear();
  });

  it("creates a real document from markdown", async () => {
    const response = await POST(request({
      title: " Real Contract ",
      markdown: "# Intro\n\nTerms",
      folderId: "folder_1",
    }));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      documentId: "doc_created",
      title: "Real Contract",
      branchId: "branch_created",
      branchName: "draft",
      workbenchUrl: "/documents/doc_created/workbench",
    });
    expect(mockedCreateDocumentFromMarkdown).toHaveBeenCalledWith({
      organizationId: "dev-org",
      ownerUserId: "user_1",
      title: "Real Contract",
      markdown: "# Intro\n\nTerms",
      folderId: "folder_1",
    });
  });

  it.each([
    [{ markdown: "# Intro" }, "title is required"],
    [{ title: "   ", markdown: "# Intro" }, "title is required"],
    [{ title: "Contract" }, "markdown is required"],
    [{ title: "Contract", markdown: 12 }, "markdown is required"],
  ])("returns 400 for invalid input %#", async (body, error) => {
    const response = await POST(request(body));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error });
    expect(mockedCreateDocumentFromMarkdown).not.toHaveBeenCalled();
  });
});
