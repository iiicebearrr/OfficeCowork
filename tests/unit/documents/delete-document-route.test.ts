import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE } from "@/app/api/documents/[documentId]/route";
import {
  DocumentTrashError,
  trashDocument,
} from "@/src/lib/documents/trash";

vi.mock("@/src/lib/auth/dev-session", () => ({
  getDevUserId: vi.fn(async () => "user_1"),
}));

vi.mock("@/src/lib/documents/trash", () => ({
  DocumentTrashError: class DocumentTrashError extends Error {
    constructor(message: string, readonly status: 400 | 404 = 400) {
      super(message);
      this.name = "DocumentTrashError";
    }
  },
  trashDocument: vi.fn(async () => ({
    id: "doc_1",
    deletedAt: new Date("2026-06-20T00:00:00.000Z"),
    trashExpiresAt: new Date("2026-06-27T00:00:00.000Z"),
  })),
}));

const mockedTrashDocument = vi.mocked(trashDocument);

describe("DELETE /api/documents/:documentId", () => {
  beforeEach(() => {
    mockedTrashDocument.mockClear();
  });

  it("moves the document to trash through the service layer", async () => {
    const response = await DELETE(new Request("http://localhost/api/documents/doc_1"), {
      params: Promise.resolve({ documentId: "doc_1" }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      document: {
        id: "doc_1",
        deletedAt: "2026-06-20T00:00:00.000Z",
        trashExpiresAt: "2026-06-27T00:00:00.000Z",
      },
    });
    expect(mockedTrashDocument).toHaveBeenCalledWith({
      documentId: "doc_1",
      actorUserId: "user_1",
    });
  });

  it("returns service errors as route errors", async () => {
    mockedTrashDocument.mockRejectedValueOnce(new DocumentTrashError("document not found", 404));

    const response = await DELETE(new Request("http://localhost/api/documents/missing"), {
      params: Promise.resolve({ documentId: "missing" }),
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "document not found" });
  });
});
