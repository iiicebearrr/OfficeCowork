import { beforeEach, describe, expect, it, vi } from "vitest";
import { headers } from "next/headers";
import { POST as autosave } from "@/app/api/documents/[documentId]/autosave/route";
import { POST as merge } from "@/app/api/documents/[documentId]/merge/route";
import { POST as review } from "@/app/api/documents/[documentId]/review/route";
import { enqueueJob } from "@/src/lib/jobs/queue";

vi.mock("next/headers", () => ({
  headers: vi.fn(),
}));

vi.mock("@/src/lib/jobs/queue", () => ({
  enqueueJob: vi.fn(),
}));

const mockedHeaders = vi.mocked(headers);
const mockedEnqueueJob = vi.mocked(enqueueJob);

function request(body: unknown) {
  return new Request("http://localhost/api/documents/doc_1", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

function documentParams(documentId = "doc_1") {
  return { params: Promise.resolve({ documentId }) };
}

beforeEach(() => {
  mockedHeaders.mockResolvedValue({
    get: (name: string) => (
      name.toLowerCase() === "x-officecowork-user-id" ? "dev-user-reviewer" : null
    ),
  } as Awaited<ReturnType<typeof headers>>);
  mockedEnqueueJob.mockReset();
});

describe("document review routes", () => {
  it("autosaves a document section and enqueues a preview build", async () => {
    mockedEnqueueJob.mockResolvedValueOnce({ id: "job_preview_1" } as Awaited<ReturnType<typeof enqueueJob>>);

    const response = await autosave(request({
      sectionId: "sec_1",
      markdown: "# Updated",
    }), documentParams());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      saveState: "saved_to_workspace",
      previewJobId: "job_preview_1",
    });
    expect(mockedEnqueueJob).toHaveBeenCalledWith({
      type: "preview_build",
      createdByUserId: "dev-user-reviewer",
      payload: {
        documentId: "doc_1",
        reason: "autosave",
        sectionId: "sec_1",
      },
    });
  });

  it.each([
    ["", { sectionId: "sec_1", markdown: "# Updated" }],
    ["doc_1", { markdown: "# Updated" }],
    ["doc_1", { sectionId: "sec_1", markdown: 42 }],
  ])("rejects invalid autosave input %#", async (documentId, body) => {
    const response = await autosave(request(body), documentParams(documentId));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "documentId, sectionId, and markdown are required",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it("returns an open review for a document", async () => {
    const response = await review(request({}), documentParams());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      reviewId: "review_doc_1",
      documentId: "doc_1",
      requestedByUserId: "dev-user-reviewer",
      status: "open",
    });
  });

  it("enqueues a document review merge", async () => {
    mockedEnqueueJob.mockResolvedValueOnce({ id: "job_merge_1" } as Awaited<ReturnType<typeof enqueueJob>>);

    const response = await merge(request({}), documentParams());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      mergeJobId: "job_merge_1",
    });
    expect(mockedEnqueueJob).toHaveBeenCalledWith({
      type: "git_merge",
      createdByUserId: "dev-user-reviewer",
      payload: {
        reviewId: "review_doc_1",
      },
    });
  });
});
