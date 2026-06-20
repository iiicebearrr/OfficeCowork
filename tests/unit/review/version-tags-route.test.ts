import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/documents/[documentId]/tags/route";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import {
  PermissionDeniedError,
  requirePermission,
} from "@/src/lib/permissions/service";
import { createVersionTag, listVersionTags } from "@/src/lib/review/version-tags";

vi.mock("@/src/lib/auth/dev-session", () => ({
  getDevUserId: vi.fn(async () => "reviewer_1"),
}));

vi.mock("@/src/lib/permissions/service", () => ({
  PermissionDeniedError: class PermissionDeniedError extends Error {
    readonly status = 403;

    constructor(message = "Permission denied") {
      super(message);
      this.name = "PermissionDeniedError";
    }
  },
  requirePermission: vi.fn(async () => ({ allowed: true, reason: "dev_fallback_no_grants" })),
}));

vi.mock("@/src/lib/review/version-tags", () => ({
  createVersionTag: vi.fn(),
  listVersionTags: vi.fn(),
  VersionTagError: class VersionTagError extends Error {
    constructor(message: string, readonly status: number) {
      super(message);
      this.name = "VersionTagError";
    }
  },
}));

const mockedListVersionTags = vi.mocked(listVersionTags);
const mockedCreateVersionTag = vi.mocked(createVersionTag);
const mockedGetDevUserId = vi.mocked(getDevUserId);
const mockedRequirePermission = vi.mocked(requirePermission);

function tagRequest(body: unknown) {
  return new Request("http://localhost/api/documents/doc_1/tags", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

function deniedPermission() {
  return new PermissionDeniedError("Permission denied", {
    allowed: false,
    reason: "no_matching_grant",
  });
}

describe("GET /api/documents/[documentId]/tags", () => {
  beforeEach(() => {
    mockedListVersionTags.mockReset();
    mockedCreateVersionTag.mockReset();
    mockedGetDevUserId.mockReset();
    mockedGetDevUserId.mockResolvedValue("reviewer_1");
    mockedRequirePermission.mockReset();
    mockedRequirePermission.mockResolvedValue({ allowed: true, reason: "dev_fallback_no_grants" });
  });

  it("returns version tags for the document", async () => {
    mockedListVersionTags.mockResolvedValueOnce([
      {
        id: "tag_1",
        tagName: "v1.0.0",
        commitHash: "abc123",
        releaseNotes: "Approved baseline",
        createdAt: "2026-06-20T00:00:00.000Z",
        createdBy: "Reviewer",
      },
    ]);

    const response = await GET(new Request("http://localhost/api/documents/doc_1/tags"), {
      params: Promise.resolve({ documentId: "doc_1" }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      tags: [
        {
          id: "tag_1",
          tagName: "v1.0.0",
          commitHash: "abc123",
          releaseNotes: "Approved baseline",
          createdAt: "2026-06-20T00:00:00.000Z",
          createdBy: "Reviewer",
        },
      ],
    });
    expect(mockedListVersionTags).toHaveBeenCalledWith("doc_1");
  });

  it("requires merge permission before creating a version tag", async () => {
    mockedCreateVersionTag.mockResolvedValueOnce({
      id: "tag_1",
      documentId: "doc_1",
      tagName: "v1.0.0",
      commitHash: "abc123",
      releaseNotes: null,
      createdByUserId: "reviewer_1",
      createdAt: new Date("2026-06-20T00:00:00.000Z"),
    });

    const response = await POST(tagRequest({ tagName: "v1.0.0" }), {
      params: Promise.resolve({ documentId: "doc_1" }),
    });

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      tagId: "tag_1",
      tagName: "v1.0.0",
      commitHash: "abc123",
    });
    expect(mockedRequirePermission).toHaveBeenCalledWith({
      userId: "reviewer_1",
      action: "merge",
      target: {
        documentId: "doc_1",
      },
      allowDevFallbackWhenNoGrants: true,
    });
  });

  it("returns 403 when the user lacks permission to tag main", async () => {
    mockedRequirePermission.mockRejectedValueOnce(deniedPermission());

    const response = await POST(tagRequest({ tagName: "v1.0.0" }), {
      params: Promise.resolve({ documentId: "doc_1" }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "permission_denied",
    });
    expect(mockedCreateVersionTag).not.toHaveBeenCalled();
  });
});
