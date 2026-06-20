import { beforeEach, describe, expect, it, vi } from "vitest";
import { headers } from "next/headers";

const fakeDb = vi.hoisted(() => {
  const activeExpiry = new Date("2026-06-20T12:01:00.000Z");
  const prisma = {
    $transaction: vi.fn(),
    sectionLock: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };

  return {
    activeExpiry,
    prisma,
    reset() {
      prisma.$transaction.mockReset();
      prisma.$transaction.mockImplementation(async (callback: (tx: typeof prisma) => unknown) => callback(prisma));
      prisma.sectionLock.findFirst.mockReset();
      prisma.sectionLock.create.mockReset();
      prisma.sectionLock.update.mockReset();
    },
  };
});

vi.mock("next/headers", () => ({
  headers: vi.fn(),
}));

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

import { POST } from "@/app/api/locks/route";

const mockedHeaders = vi.mocked(headers);

beforeEach(() => {
  fakeDb.reset();
  mockedHeaders.mockReset();
  mockedHeaders.mockResolvedValue({
    get: (name: string) => (
      name.toLowerCase() === "x-officecowork-user-id" ? "u2" : null
    ),
  } as Awaited<ReturnType<typeof headers>>);
});

describe("POST /api/locks", () => {
  it("returns 503 when the database client cannot initialize", async () => {
    fakeDb.prisma.$transaction.mockRejectedValue(Object.assign(
      new Error("Environment variable not found: DATABASE_URL"),
      { name: "PrismaClientInitializationError" },
    ));

    const response = await POST(new Request("http://localhost/api/locks", {
      method: "POST",
      body: JSON.stringify({
        documentId: "doc_1",
        branchId: "branch_1",
        sectionId: "sec_1",
      }),
    }));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "database_unavailable",
      message: "Database is not configured. Set DATABASE_URL before acquiring section locks.",
    });
  });

  it("returns 409 when another user holds an active section lock", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-20T12:00:00.000Z"));
    fakeDb.prisma.sectionLock.findFirst.mockResolvedValue({
      id: "lock_1",
      documentId: "doc_1",
      branchId: "branch_1",
      sectionId: "sec_1",
      userId: "u1",
      status: "active",
      expiresAt: fakeDb.activeExpiry,
      lastHeartbeatAt: new Date("2026-06-20T12:00:00.000Z"),
    });

    let response: Response;
    try {
      response = await POST(new Request("http://localhost/api/locks", {
        method: "POST",
        body: JSON.stringify({
          documentId: "doc_1",
          branchId: "branch_1",
          sectionId: "sec_1",
        }),
      }));
    } finally {
      vi.useRealTimers();
    }

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: "section_lock_conflict",
      message: "Section is locked by another user",
      lock: {
        id: "lock_1",
        documentId: "doc_1",
        branchId: "branch_1",
        sectionId: "sec_1",
        userId: "u1",
        status: "active",
        expiresAt: "2026-06-20T12:01:00.000Z",
      },
    });
  });
});
