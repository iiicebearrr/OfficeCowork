import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import simpleGit from "simple-git";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { headers } from "next/headers";
import { POST as autosave } from "@/app/api/documents/[documentId]/autosave/route";
import { POST as approve } from "@/app/api/documents/[documentId]/review/[reviewId]/approve/route";
import { POST as merge } from "@/app/api/documents/[documentId]/merge/route";
import { POST as review } from "@/app/api/documents/[documentId]/review/route";
import { createInitialManifest } from "@/src/lib/content/manifest";
import { documentRepoPath } from "@/src/lib/content/paths";
import { DocumentRepo } from "@/src/lib/git/document-repo";
import { enqueueJob } from "@/src/lib/jobs/queue";
import {
  PermissionDeniedError,
  requirePermission,
} from "@/src/lib/permissions/service";

const fakeDb = vi.hoisted(() => {
  const branches = [
    { id: "branch_repo_1", documentId: "doc_1", name: "draft", status: "active" },
  ];
  const reviews: Array<{
    id: string;
    documentId: string;
    branchId: string;
    requestedByUserId: string;
    reviewerUserId?: string | null;
    status: string;
  }> = [];

  return {
    reviews,
    reset() {
      reviews.length = 0;
    },
    prisma: {
      branch: {
        findFirst: vi.fn(async ({ where }: {
          where: {
            documentId?: string;
            name?: string;
            OR?: Array<{ id?: string } | { name?: string }>;
          };
        }) => {
          return branches.find((branch) => {
            if (where.documentId !== undefined && branch.documentId !== where.documentId) {
              return false;
            }

            if (!where.OR) {
              return where.name ? branch.name === where.name : branch.name === "draft";
            }

            return where.OR.some((candidate) =>
              ("id" in candidate && candidate.id === branch.id)
              || ("name" in candidate && candidate.name === branch.name),
            );
          }) ?? null;
        }),
      },
      review: {
        findFirst: vi.fn(async ({ where }: {
          where: { id?: string; documentId?: string; branchId?: string; status?: string };
        }) => {
          return reviews.find((reviewRecord) => {
            if (where.id !== undefined && reviewRecord.id !== where.id) {
              return false;
            }
            if (where.documentId !== undefined && reviewRecord.documentId !== where.documentId) {
              return false;
            }
            if (where.branchId !== undefined && reviewRecord.branchId !== where.branchId) {
              return false;
            }
            if (where.status !== undefined && reviewRecord.status !== where.status) {
              return false;
            }
            return true;
          }) ?? null;
        }),
        create: vi.fn(async ({ data }: {
          data: { documentId: string; branchId: string; requestedByUserId: string };
        }) => {
          const reviewRecord = {
            id: `review_${reviews.length + 1}`,
            documentId: data.documentId,
            branchId: data.branchId,
            requestedByUserId: data.requestedByUserId,
            status: "open",
          };
          reviews.push(reviewRecord);
          return reviewRecord;
        }),
        update: vi.fn(async ({ where, data }: {
          where: { id: string };
          data: { status?: string; reviewerUserId?: string };
        }) => {
          const reviewRecord = reviews.find((candidate) => candidate.id === where.id);
          if (!reviewRecord) {
            throw new Error(`review ${where.id} not found`);
          }
          Object.assign(reviewRecord, data);
          return reviewRecord;
        }),
      },
      auditEvent: {
        create: vi.fn(async ({ data }) => ({
          id: `audit_${data.entityId}`,
          ...data,
          createdAt: new Date("2026-06-20T00:00:00.000Z"),
        })),
      },
    },
  };
});

vi.mock("next/headers", () => ({
  headers: vi.fn(),
}));

vi.mock("@/src/lib/jobs/queue", () => ({
  enqueueJob: vi.fn(),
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

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

const mockedHeaders = vi.mocked(headers);
const mockedEnqueueJob = vi.mocked(enqueueJob);
const mockedRequirePermission = vi.mocked(requirePermission);
let tempRoot: string;
let originalContentRoot: string | undefined;

function request(body: unknown) {
  return new Request("http://localhost/api/documents/doc_1", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

function rawRequest(body: string) {
  return new Request("http://localhost/api/documents/doc_1", {
    method: "POST",
    body,
  });
}

function documentParams(documentId = "doc_1") {
  return { params: Promise.resolve({ documentId }) };
}

function deniedPermission() {
  return new PermissionDeniedError("Permission denied", {
    allowed: false,
    reason: "no_matching_grant",
  });
}

function seedReview(input: {
  id: string;
  documentId?: string;
  branchId?: string;
  requestedByUserId?: string;
  status?: string;
}) {
  const reviewRecord = {
    id: input.id,
    documentId: input.documentId ?? "doc_1",
    branchId: input.branchId ?? "branch_repo_1",
    requestedByUserId: input.requestedByUserId ?? "dev-user-reviewer",
    status: input.status ?? "open",
  };

  fakeDb.reviews.push(reviewRecord);
  return reviewRecord;
}

async function createDocumentWorkspace() {
  const repoPath = documentRepoPath("doc_1");
  const repo = new DocumentRepo(repoPath);
  const manifest = createInitialManifest({
    documentId: "doc_1",
    title: "Policy",
    sections: [
      { id: "sec_1", title: "Intro", level: 1, markdown: "# Intro\n" },
    ],
  });

  await repo.init();
  await repo.writeFile("document.json", JSON.stringify(manifest, null, 2));
  await repo.writeFile("sections/0001-intro.md", "# Intro\n");
  await repo.commit("Initial import");
  await repo.createBranch("draft");
  await repo.checkout("main");

  return { repoPath };
}

beforeEach(async () => {
  originalContentRoot = process.env.CONTENT_ROOT;
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-routes-"));
  process.env.CONTENT_ROOT = tempRoot;
  fakeDb.reset();
  fakeDb.prisma.branch.findFirst.mockClear();
  fakeDb.prisma.review.findFirst.mockClear();
  fakeDb.prisma.review.create.mockClear();
  fakeDb.prisma.review.update.mockClear();
  fakeDb.prisma.auditEvent.create.mockClear();
  mockedHeaders.mockResolvedValue({
    get: (name: string) => (
      name.toLowerCase() === "x-officecowork-user-id" ? "dev-user-reviewer" : null
    ),
  } as Awaited<ReturnType<typeof headers>>);
  mockedEnqueueJob.mockReset();
  mockedRequirePermission.mockReset();
  mockedRequirePermission.mockResolvedValue({ allowed: true, reason: "dev_fallback_no_grants" });
});

afterEach(async () => {
  if (originalContentRoot === undefined) {
    delete process.env.CONTENT_ROOT;
  } else {
    process.env.CONTENT_ROOT = originalContentRoot;
  }
  await rm(tempRoot, { recursive: true, force: true });
});

describe("document review routes", () => {
  it("autosaves a document section and enqueues a preview build", async () => {
    const { repoPath } = await createDocumentWorkspace();
    mockedEnqueueJob.mockResolvedValueOnce({ id: "job_preview_1" } as Awaited<ReturnType<typeof enqueueJob>>);

    const response = await autosave(request({
      branchId: "draft",
      sectionId: "sec_1",
      markdown: "# Updated",
    }), documentParams());

    expect(response.status).toBe(200);
    const json = await response.json() as {
      saveState: string;
      previewJobId: string;
      checkpointCommit: string;
    };
    expect(json).toEqual({
      saveState: "saved_to_workspace",
      previewJobId: "job_preview_1",
      checkpointCommit: expect.stringMatching(/^[0-9a-f]{40}$/),
    });
    expect(mockedEnqueueJob).toHaveBeenCalledWith({
      type: "preview_build",
      documentId: "doc_1",
      createdByUserId: "dev-user-reviewer",
      payload: {
        documentId: "doc_1",
        branchId: "branch_repo_1",
        reason: "autosave",
        sectionId: "sec_1",
      },
    });
    await expect(readFile(path.join(repoPath, "sections", "0001-intro.md"), "utf8")).resolves.toBe(
      "# Updated",
    );
    const git = simpleGit(repoPath);
    await expect(git.raw(["rev-parse", "draft"])).resolves.toBe(`${json.checkpointCommit}\n`);
    await expect(git.raw(["show", `${json.checkpointCommit}:sections/0001-intro.md`])).resolves.toBe(
      "# Updated",
    );
    expect(mockedRequirePermission).toHaveBeenCalledWith({
      userId: "dev-user-reviewer",
      action: "edit",
      target: {
        documentId: "doc_1",
        branchId: "branch_repo_1",
        sectionId: "sec_1",
      },
      allowDevFallbackWhenNoGrants: true,
    });
  });

  it("rejects autosave when the user lacks section edit permission", async () => {
    const { repoPath } = await createDocumentWorkspace();
    mockedRequirePermission.mockRejectedValueOnce(deniedPermission());

    const response = await autosave(request({
      branchId: "draft",
      sectionId: "sec_1",
      markdown: "# Forbidden update",
    }), documentParams());

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "permission_denied",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
    await expect(readFile(path.join(repoPath, "sections", "0001-intro.md"), "utf8")).resolves.toBe(
      "# Intro\n",
    );
  });

  it("autosaves with a persisted branch id by checking out the branch name", async () => {
    const { repoPath } = await createDocumentWorkspace();
    mockedEnqueueJob.mockResolvedValueOnce({ id: "job_preview_1" } as Awaited<ReturnType<typeof enqueueJob>>);

    const response = await autosave(request({
      branchId: "branch_repo_1",
      sectionId: "sec_1",
      markdown: "# Updated through branch id",
    }), documentParams());

    expect(response.status).toBe(200);
    await expect(readFile(path.join(repoPath, "sections", "0001-intro.md"), "utf8")).resolves.toBe(
      "# Updated through branch id",
    );
    expect(mockedEnqueueJob).toHaveBeenCalledWith({
      type: "preview_build",
      documentId: "doc_1",
      createdByUserId: "dev-user-reviewer",
      payload: {
        documentId: "doc_1",
        branchId: "branch_repo_1",
        reason: "autosave",
        sectionId: "sec_1",
      },
    });
  });

  it("rejects autosave when no branch id is supplied", async () => {
    const response = await autosave(request({
      sectionId: "sec_1",
      markdown: "# Main update",
    }), documentParams());

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "documentId, branchId, sectionId, and markdown are required",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it("rejects autosave to the main branch", async () => {
    const response = await autosave(request({
      branchId: "main",
      sectionId: "sec_1",
      markdown: "# Main update",
    }), documentParams());

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "branchId must target a non-main branch",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it("returns the existing branch head when autosave content is already current", async () => {
    const { repoPath } = await createDocumentWorkspace();
    const git = simpleGit(repoPath);
    const existingDraftHead = (await git.raw(["rev-parse", "draft"])).trim();
    mockedEnqueueJob.mockResolvedValueOnce({ id: "job_preview_1" } as Awaited<ReturnType<typeof enqueueJob>>);

    const response = await autosave(request({
      branchId: "draft",
      sectionId: "sec_1",
      markdown: "# Intro\n",
    }), documentParams());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      saveState: "saved_to_workspace",
      previewJobId: "job_preview_1",
      checkpointCommit: existingDraftHead,
    });
  });

  it("autosaves a section that exists only on the target branch", async () => {
    const { repoPath } = await createDocumentWorkspace();
    const repo = new DocumentRepo(repoPath);
    const draftManifest = createInitialManifest({
      documentId: "doc_1",
      title: "Policy",
      sections: [
        { id: "sec_1", title: "Intro", level: 1, markdown: "# Intro\n" },
        { id: "sec_draft", title: "Draft only", level: 1, markdown: "# Draft only\n" },
      ],
    });

    await repo.checkout("draft");
    await repo.writeFile("document.json", JSON.stringify(draftManifest, null, 2));
    await repo.writeFile("sections/0002-draft-only.md", "# Draft only\n");
    await repo.commit("Add draft-only section");
    await repo.checkout("main");
    mockedEnqueueJob.mockResolvedValueOnce({ id: "job_preview_1" } as Awaited<ReturnType<typeof enqueueJob>>);

    const response = await autosave(request({
      branchId: "draft",
      sectionId: "sec_draft",
      markdown: "# Draft update",
    }), documentParams());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      saveState: "saved_to_workspace",
      previewJobId: "job_preview_1",
      checkpointCommit: expect.stringMatching(/^[0-9a-f]{40}$/),
    });
    expect(mockedEnqueueJob).toHaveBeenCalledWith({
      type: "preview_build",
      documentId: "doc_1",
      createdByUserId: "dev-user-reviewer",
      payload: {
        documentId: "doc_1",
        branchId: "branch_repo_1",
        reason: "autosave",
        sectionId: "sec_draft",
      },
    });
    await expect(readFile(path.join(repoPath, "sections", "0002-draft-only.md"), "utf8")).resolves.toBe(
      "# Draft update",
    );
  });

  it.each([
    ["", { sectionId: "sec_1", markdown: "# Updated" }],
    ["doc_1", { markdown: "# Updated" }],
    ["doc_1", { sectionId: "sec_1", markdown: 42 }],
  ])("rejects invalid autosave input %#", async (documentId, body) => {
    const response = await autosave(request(body), documentParams(documentId));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "documentId, branchId, sectionId, and markdown are required",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it.each([
    ["null", request(null)],
    ["malformed", rawRequest("{")],
  ])("rejects %s autosave JSON input", async (_label, invalidRequest) => {
    const response = await autosave(invalidRequest, documentParams());

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "documentId, branchId, sectionId, and markdown are required",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it("does not claim autosave success when the document manifest is missing", async () => {
    const repo = new DocumentRepo(documentRepoPath("doc_1"));
    await repo.init();
    await repo.writeFile(".gitkeep", "");
    await repo.commit("Initial empty document workspace");
    await repo.createBranch("draft");
    await repo.checkout("main");

    const response = await autosave(request({
      branchId: "draft",
      sectionId: "sec_1",
      markdown: "# Updated",
    }), documentParams());

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "Document manifest not found",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it("returns an open review for a document", async () => {
    const response = await review(request({ branchId: "branch_repo_1" }), documentParams());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      reviewId: "review_1",
      documentId: "doc_1",
      branchId: "branch_repo_1",
      requestedByUserId: "dev-user-reviewer",
      status: "open",
    });
    expect(mockedRequirePermission).toHaveBeenCalledWith({
      userId: "dev-user-reviewer",
      action: "edit",
      target: {
        documentId: "doc_1",
        branchId: "branch_repo_1",
      },
      allowDevFallbackWhenNoGrants: true,
    });
    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        documentId: "doc_1",
        userId: "dev-user-reviewer",
        action: "review.requested",
        entityType: "review",
        entityId: "review_1",
      }),
    });
  });

  it("rejects review request when the user lacks branch edit permission", async () => {
    mockedRequirePermission.mockRejectedValueOnce(deniedPermission());

    const response = await review(request({ branchId: "branch_repo_1" }), documentParams());

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "permission_denied",
    });
    expect(fakeDb.prisma.review.create).not.toHaveBeenCalled();
  });

  it("fetches an existing open review for a document branch", async () => {
    seedReview({ id: "review_existing", status: "open" });

    const response = await review(request({ branchId: "branch_repo_1" }), documentParams());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      reviewId: "review_existing",
      documentId: "doc_1",
      branchId: "branch_repo_1",
      requestedByUserId: "dev-user-reviewer",
      status: "open",
    });
    expect(fakeDb.prisma.review.create).not.toHaveBeenCalled();
  });

  it("rejects merge when no review id is supplied", async () => {
    const response = await merge(request({ branchId: "branch_repo_1" }), documentParams());

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "reviewId is required",
    });
    expect(fakeDb.prisma.review.create).not.toHaveBeenCalled();
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it("does not create a review while handling a merge for a missing review id", async () => {
    const response = await merge(request({ reviewId: "review_missing" }), documentParams());

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "Review not found",
    });
    expect(fakeDb.prisma.review.create).not.toHaveBeenCalled();
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it("rejects merge for an unapproved review", async () => {
    seedReview({ id: "review_open", status: "open" });

    const response = await merge(request({ reviewId: "review_open" }), documentParams());

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: "Review must be approved before merge",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it("enqueues a document review merge for an approved review", async () => {
    seedReview({ id: "review_approved", status: "approved" });
    mockedEnqueueJob.mockResolvedValueOnce({ id: "job_merge_1" } as Awaited<ReturnType<typeof enqueueJob>>);

    const response = await merge(request({ reviewId: "review_approved" }), documentParams());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      mergeJobId: "job_merge_1",
    });
    expect(mockedEnqueueJob).toHaveBeenCalledWith({
      type: "git_merge",
      documentId: "doc_1",
      createdByUserId: "dev-user-reviewer",
      payload: {
        reviewId: "review_approved",
      },
    });
    expect(fakeDb.prisma.review.create).not.toHaveBeenCalled();
    expect(mockedRequirePermission).toHaveBeenCalledWith({
      userId: "dev-user-reviewer",
      action: "merge",
      target: {
        documentId: "doc_1",
        branchId: "branch_repo_1",
      },
      allowDevFallbackWhenNoGrants: true,
    });
  });

  it("rejects merge when the user lacks merge permission", async () => {
    seedReview({ id: "review_approved", status: "approved" });
    mockedRequirePermission.mockRejectedValueOnce(deniedPermission());

    const response = await merge(request({ reviewId: "review_approved" }), documentParams());

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "permission_denied",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it("approves a review when the user has review permission", async () => {
    seedReview({ id: "review_open", status: "open" });

    const response = await approve(new Request("http://localhost/api/documents/doc_1/review/review_open/approve", {
      method: "POST",
    }), {
      params: Promise.resolve({ documentId: "doc_1", reviewId: "review_open" }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      reviewId: "review_open",
      status: "approved",
      reviewerUserId: "dev-user-reviewer",
    });
    expect(mockedRequirePermission).toHaveBeenCalledWith({
      userId: "dev-user-reviewer",
      action: "review",
      target: {
        documentId: "doc_1",
        branchId: "branch_repo_1",
      },
      allowDevFallbackWhenNoGrants: true,
    });
    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        documentId: "doc_1",
        userId: "dev-user-reviewer",
        action: "review.approved",
        entityType: "review",
        entityId: "review_open",
      }),
    });
  });

  it("rejects review approval when the user lacks review permission", async () => {
    seedReview({ id: "review_open", status: "open" });
    mockedRequirePermission.mockRejectedValueOnce(deniedPermission());

    const response = await approve(new Request("http://localhost/api/documents/doc_1/review/review_open/approve", {
      method: "POST",
    }), {
      params: Promise.resolve({ documentId: "doc_1", reviewId: "review_open" }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "permission_denied",
    });
    expect(fakeDb.prisma.review.update).not.toHaveBeenCalled();
  });
});
