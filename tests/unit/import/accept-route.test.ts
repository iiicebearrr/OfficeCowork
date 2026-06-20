import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/imports/[importId]/accept/route";
import { enqueueJob } from "@/src/lib/jobs/queue";

vi.mock("@/src/lib/auth/dev-session", () => ({
  getDevUserId: vi.fn(async () => "user_1"),
}));

vi.mock("@/src/lib/jobs/queue", () => ({
  enqueueJob: vi.fn(async () => ({ id: "job_1" })),
}));

const fakeDb = vi.hoisted(() => ({
  prisma: {
    importSession: {
      findUnique: vi.fn(async () => ({ documentId: "doc_1" })),
    },
  },
}));

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

const mockedEnqueueJob = vi.mocked(enqueueJob);

function acceptRequest(body: unknown) {
  return new Request("http://localhost/api/imports/import_1/accept", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

function rawAcceptRequest(body: string) {
  return new Request("http://localhost/api/imports/import_1/accept", {
    method: "POST",
    body,
  });
}

const context = {
  params: Promise.resolve({ importId: "import_1" }),
};

describe("POST /api/imports/[importId]/accept", () => {
  beforeEach(() => {
    mockedEnqueueJob.mockClear();
    fakeDb.prisma.importSession.findUnique.mockClear();
    fakeDb.prisma.importSession.findUnique.mockResolvedValue({ documentId: "doc_1" });
  });

  it("returns 400 for malformed JSON", async () => {
    const response = await POST(rawAcceptRequest("{"), context);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Request body must be a JSON object",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it("returns 400 for JSON null", async () => {
    const response = await POST(acceptRequest(null), context);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Request body must be a JSON object",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it.each([
    [{ acceptedSectionIds: [""] }],
    [{ acceptedSectionIds: ["   "] }],
    [{ acceptedSectionIds: [12] }],
    [{ acceptedSectionIds: ["sec_1", null] }],
    [{ acceptedSectionIds: "sec_1" }],
  ])("returns 400 for invalid acceptedSectionIds %#", async (body) => {
    const response = await POST(acceptRequest(body), context);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "acceptedSectionIds must be an array of non-empty strings",
    });
    expect(mockedEnqueueJob).not.toHaveBeenCalled();
  });

  it("enqueues a docx_compare job for valid acceptedSectionIds", async () => {
    const response = await POST(acceptRequest({ acceptedSectionIds: [" sec_1 ", "sec_2"] }), context);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ jobId: "job_1" });
    expect(mockedEnqueueJob).toHaveBeenCalledWith({
      type: "docx_compare",
      documentId: "doc_1",
      createdByUserId: "user_1",
      payload: {
        importId: "import_1",
        acceptedSectionIds: ["sec_1", "sec_2"],
      },
    });
  });
});
