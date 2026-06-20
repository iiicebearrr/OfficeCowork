import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/imports/[importId]/accept/route";

vi.mock("@/src/lib/auth/dev-session", () => ({
  getDevUserId: vi.fn(async () => "user_1"),
}));

const fakeDb = vi.hoisted(() => ({
  prisma: {
    $transaction: vi.fn(async (callback: (tx: typeof fakeDb.prisma) => unknown) => callback(fakeDb.prisma)),
    importSession: {
      findUnique: vi.fn(async (): Promise<unknown> => ({
        id: "import_1",
        documentId: "doc_1",
        branchId: "branch_1",
        status: "compared",
        sourceFilename: "Plan.docx",
        comparison: {
          schemaVersion: 1,
          sections: [],
        },
      })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    job: {
      create: vi.fn(async () => ({ id: "job_1" })),
    },
  },
}));

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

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
    fakeDb.prisma.$transaction.mockClear();
    fakeDb.prisma.importSession.findUnique.mockClear();
    fakeDb.prisma.importSession.updateMany.mockClear();
    fakeDb.prisma.importSession.updateMany.mockResolvedValue({ count: 1 });
    fakeDb.prisma.job.create.mockClear();
    fakeDb.prisma.job.create.mockResolvedValue({ id: "job_1" });
    fakeDb.prisma.importSession.findUnique.mockResolvedValue({
      id: "import_1",
      documentId: "doc_1",
      branchId: "branch_1",
      status: "compared",
      sourceFilename: "Plan.docx",
      comparison: {
        schemaVersion: 1,
        sections: [],
      },
    });
  });

  it("returns import status and comparison details", async () => {
    const response = await GET(new Request("http://localhost/api/imports/import_1/accept"), context);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      import: {
        id: "import_1",
        documentId: "doc_1",
        branchId: "branch_1",
        status: "compared",
        sourceFilename: "Plan.docx",
        comparison: {
          schemaVersion: 1,
          sections: [],
        },
      },
    });
  });

  it("returns 400 for malformed JSON", async () => {
    const response = await POST(rawAcceptRequest("{"), context);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Request body must be a JSON object",
    });
    expect(fakeDb.prisma.job.create).not.toHaveBeenCalled();
  });

  it("returns 400 for JSON null", async () => {
    const response = await POST(acceptRequest(null), context);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Request body must be a JSON object",
    });
    expect(fakeDb.prisma.job.create).not.toHaveBeenCalled();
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
    expect(fakeDb.prisma.job.create).not.toHaveBeenCalled();
  });

  it("claims the import session and enqueues a docx_compare job for valid acceptedSectionIds", async () => {
    const response = await POST(acceptRequest({ acceptedSectionIds: [" sec_1 ", "sec_2"] }), context);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ jobId: "job_1" });
    expect(fakeDb.prisma.importSession.updateMany).toHaveBeenCalledWith({
      where: {
        id: "import_1",
        status: "compared",
      },
      data: {
        status: "accepting",
      },
    });
    expect(fakeDb.prisma.job.create).toHaveBeenCalledWith({
      data: {
        type: "docx_compare",
        documentId: "doc_1",
        createdByUserId: "user_1",
        payload: {
          importId: "import_1",
          acceptedSectionIds: ["sec_1", "sec_2"],
        },
      },
    });
  });

  it("returns 409 when the import comparison is not ready", async () => {
    fakeDb.prisma.importSession.findUnique.mockResolvedValueOnce({
      id: "import_1",
      documentId: "doc_1",
      branchId: "branch_1",
      status: "uploaded",
      sourceFilename: "Plan.docx",
      comparison: null,
    });

    const response = await POST(acceptRequest({ acceptedSectionIds: ["sec_1"] }), context);

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: "import comparison is not ready",
    });
    expect(fakeDb.prisma.job.create).not.toHaveBeenCalled();
  });

  it("returns 409 when another accept request already claimed the import", async () => {
    fakeDb.prisma.importSession.updateMany.mockResolvedValueOnce({ count: 0 });

    const response = await POST(acceptRequest({ acceptedSectionIds: ["sec_1"] }), context);

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: "import comparison is not ready",
    });
    expect(fakeDb.prisma.job.create).not.toHaveBeenCalled();
  });
});
