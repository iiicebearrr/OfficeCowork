import { beforeEach, describe, expect, it, vi } from "vitest";

const fakeDb = vi.hoisted(() => {
  const prisma = {
    $transaction: vi.fn(),
    sectionLock: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  return {
    prisma,
    reset() {
      prisma.$transaction.mockReset();
      prisma.$transaction.mockImplementation(async (callback: (tx: typeof prisma) => unknown) => callback(prisma));
      prisma.sectionLock.findFirst.mockReset();
      prisma.sectionLock.create.mockReset();
      prisma.sectionLock.update.mockReset();
      prisma.sectionLock.updateMany.mockReset();
    },
  };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

import {
  acquireSectionLock,
  SectionLockConflictError,
} from "@/src/lib/sections/locks";

const now = new Date("2026-06-20T12:00:00.000Z");
const activeExpiry = new Date("2026-06-20T12:01:00.000Z");
const expiredAt = new Date("2026-06-20T11:59:00.000Z");
const renewedExpiry = new Date("2026-06-20T12:00:45.000Z");

function lockRecord(overrides: Partial<{
  id: string;
  documentId: string;
  branchId: string;
  sectionId: string;
  userId: string;
  status: string;
  expiresAt: Date;
  lastHeartbeatAt: Date;
}> = {}) {
  return {
    id: "lock_1",
    documentId: "doc_1",
    branchId: "branch_1",
    sectionId: "sec_1",
    userId: "u1",
    status: "active",
    expiresAt: activeExpiry,
    lastHeartbeatAt: now,
    ...overrides,
  };
}

beforeEach(() => {
  fakeDb.reset();
});

describe("acquireSectionLock", () => {
  it("creates a persistent lock when no active lock exists", async () => {
    fakeDb.prisma.sectionLock.findFirst.mockResolvedValue(null);
    fakeDb.prisma.sectionLock.create.mockImplementation(async ({ data }) => ({
      id: "lock_1",
      ...data,
    }));

    await expect(acquireSectionLock({
      documentId: "doc_1",
      branchId: "branch_1",
      sectionId: "sec_1",
      userId: "u1",
      now,
    })).resolves.toEqual({
      lock: {
        id: "lock_1",
        documentId: "doc_1",
        branchId: "branch_1",
        sectionId: "sec_1",
        userId: "u1",
        status: "active",
        expiresAt: "2026-06-20T12:00:45.000Z",
      },
      outcome: "created",
    });

    expect(fakeDb.prisma.sectionLock.findFirst).toHaveBeenCalledWith({
      where: {
        OR: [
          { activeKey: "doc_1:branch_1:sec_1" },
          {
            documentId: "doc_1",
            branchId: "branch_1",
            sectionId: "sec_1",
            status: "active",
          },
        ],
      },
      orderBy: { updatedAt: "desc" },
    });
    expect(fakeDb.prisma.sectionLock.create).toHaveBeenCalledWith({
      data: {
        documentId: "doc_1",
        branchId: "branch_1",
        sectionId: "sec_1",
        userId: "u1",
        status: "active",
        activeKey: "doc_1:branch_1:sec_1",
        expiresAt: renewedExpiry,
        lastHeartbeatAt: now,
      },
    });
  });

  it("renews the existing lock when the requester owns it", async () => {
    fakeDb.prisma.sectionLock.findFirst.mockResolvedValue(lockRecord({
      userId: "u1",
      expiresAt: activeExpiry,
    }));
    fakeDb.prisma.sectionLock.update.mockImplementation(async ({ data }) => lockRecord({
      expiresAt: data.expiresAt,
      lastHeartbeatAt: data.lastHeartbeatAt,
    }));

    await expect(acquireSectionLock({
      documentId: "doc_1",
      branchId: "branch_1",
      sectionId: "sec_1",
      userId: "u1",
      now,
    })).resolves.toMatchObject({
      lock: {
        id: "lock_1",
        userId: "u1",
        expiresAt: "2026-06-20T12:00:45.000Z",
      },
      outcome: "renewed",
    });

    expect(fakeDb.prisma.sectionLock.update).toHaveBeenCalledWith({
      where: { id: "lock_1" },
      data: {
        userId: "u1",
        status: "active",
        activeKey: "doc_1:branch_1:sec_1",
        expiresAt: renewedExpiry,
        lastHeartbeatAt: now,
      },
    });
  });

  it("blocks another user while an active lock is still valid", async () => {
    fakeDb.prisma.sectionLock.findFirst.mockResolvedValue(lockRecord({
      userId: "u1",
      expiresAt: activeExpiry,
    }));

    await expect(acquireSectionLock({
      documentId: "doc_1",
      branchId: "branch_1",
      sectionId: "sec_1",
      userId: "u2",
      now,
    })).rejects.toBeInstanceOf(SectionLockConflictError);

    expect(fakeDb.prisma.sectionLock.create).not.toHaveBeenCalled();
    expect(fakeDb.prisma.sectionLock.update).not.toHaveBeenCalled();
    expect(fakeDb.prisma.sectionLock.updateMany).not.toHaveBeenCalled();
  });

  it("reports a conflict when a concurrent create wins the active lock key", async () => {
    fakeDb.prisma.sectionLock.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(lockRecord({
        userId: "u1",
        expiresAt: activeExpiry,
      }));
    fakeDb.prisma.sectionLock.create.mockRejectedValue({
      code: "P2002",
      meta: { target: ["activeKey"] },
    });

    await expect(acquireSectionLock({
      documentId: "doc_1",
      branchId: "branch_1",
      sectionId: "sec_1",
      userId: "u2",
      now,
    })).rejects.toBeInstanceOf(SectionLockConflictError);

    expect(fakeDb.prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it("renews in a fresh transaction when the same user wins a concurrent create", async () => {
    fakeDb.prisma.sectionLock.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(lockRecord({
        userId: "u1",
        expiresAt: activeExpiry,
      }));
    fakeDb.prisma.sectionLock.create.mockRejectedValue({
      code: "P2002",
      meta: { target: ["activeKey"] },
    });
    fakeDb.prisma.sectionLock.update.mockImplementation(async ({ data }) => lockRecord({
      expiresAt: data.expiresAt,
      lastHeartbeatAt: data.lastHeartbeatAt,
    }));

    await expect(acquireSectionLock({
      documentId: "doc_1",
      branchId: "branch_1",
      sectionId: "sec_1",
      userId: "u1",
      now,
    })).resolves.toMatchObject({
      lock: {
        id: "lock_1",
        userId: "u1",
        expiresAt: "2026-06-20T12:00:45.000Z",
      },
      outcome: "renewed",
    });

    expect(fakeDb.prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it("replaces an expired lock with the requesting user", async () => {
    fakeDb.prisma.sectionLock.findFirst.mockResolvedValue(lockRecord({
      userId: "u1",
      expiresAt: expiredAt,
    }));
    fakeDb.prisma.sectionLock.updateMany.mockResolvedValue({ count: 1 });
    fakeDb.prisma.sectionLock.create.mockImplementation(async ({ data }) => ({
      id: "lock_2",
      ...data,
    }));

    await expect(acquireSectionLock({
      documentId: "doc_1",
      branchId: "branch_1",
      sectionId: "sec_1",
      userId: "u2",
      now,
    })).resolves.toMatchObject({
      lock: {
        id: "lock_2",
        userId: "u2",
        expiresAt: "2026-06-20T12:00:45.000Z",
      },
      outcome: "replaced_expired",
    });

    expect(fakeDb.prisma.sectionLock.updateMany).toHaveBeenCalledWith({
      where: {
        id: "lock_1",
        status: "active",
        expiresAt: { lte: now },
      },
      data: {
        status: "expired",
        activeKey: null,
      },
    });
    expect(fakeDb.prisma.sectionLock.create).toHaveBeenCalledWith({
      data: {
        documentId: "doc_1",
        branchId: "branch_1",
        sectionId: "sec_1",
        userId: "u2",
        status: "active",
        activeKey: "doc_1:branch_1:sec_1",
        expiresAt: renewedExpiry,
        lastHeartbeatAt: now,
      },
    });
  });
});
