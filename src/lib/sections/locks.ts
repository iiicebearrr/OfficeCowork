import { prisma } from "@/src/lib/prisma";

export type SectionLockStatus = "active" | "released" | "expired";

export interface SectionLockLike {
  userId: string;
  expiresAt: string;
  status: SectionLockStatus;
}

export interface IsLockExpiredInput {
  expiresAt: string;
  now: string;
}

export interface CanAcquireLockInput {
  existing?: SectionLockLike | null;
  requesterUserId: string;
  now: string;
}

export function isLockExpired(input: IsLockExpiredInput) {
  return Date.parse(input.expiresAt) <= Date.parse(input.now);
}

export function canAcquireLock(input: CanAcquireLockInput) {
  if (!input.existing) {
    return true;
  }

  if (input.existing.status !== "active") {
    return true;
  }

  if (input.existing.userId === input.requesterUserId) {
    return true;
  }

  return isLockExpired({
    expiresAt: input.existing.expiresAt,
    now: input.now,
  });
}

export function nextLockExpiry(now = new Date(), ttlMs = 45_000) {
  return new Date(now.getTime() + ttlMs).toISOString();
}

export type SectionLockAcquireOutcome =
  | "created"
  | "renewed"
  | "replaced_expired";

export interface SectionLockResponse {
  id: string;
  documentId: string;
  branchId: string;
  sectionId: string;
  userId: string;
  status: SectionLockStatus;
  expiresAt: string;
}

export interface AcquireSectionLockInput {
  documentId: string;
  branchId: string;
  sectionId: string;
  userId: string;
  now?: Date;
  ttlMs?: number;
}

export interface AcquireSectionLockResult {
  lock: SectionLockResponse;
  outcome: SectionLockAcquireOutcome;
}

interface PersistedSectionLock {
  id: string;
  documentId: string;
  branchId: string;
  sectionId: string;
  userId: string;
  status: string;
  expiresAt: Date;
}

type SectionLockPrismaClient = Pick<typeof prisma, "sectionLock">;

type CreateActiveLockOutcome = Extract<
  SectionLockAcquireOutcome,
  "created" | "replaced_expired"
>;

export class SectionLockConflictError extends Error {
  readonly status = 409;

  constructor(readonly lock: SectionLockResponse) {
    super("Section is locked by another user");
    this.name = "SectionLockConflictError";
  }
}

export async function acquireSectionLock(
  input: AcquireSectionLockInput,
): Promise<AcquireSectionLockResult> {
  try {
    return await prisma.$transaction(async (tx) => (
      acquireSectionLockInTransaction(tx, input)
    ));
  } catch (error) {
    if (!isActiveKeyUniqueConstraintError(error)) {
      throw error;
    }

    return resolveConcurrentCreate(input, error);
  }
}

async function acquireSectionLockInTransaction(
  tx: SectionLockPrismaClient,
  input: AcquireSectionLockInput,
): Promise<AcquireSectionLockResult> {
  const now = input.now ?? new Date();
  const expiresAt = new Date(nextLockExpiry(now, input.ttlMs));
  const activeKey = getActiveLockKey(input);
  const existing = await findActiveLock(tx, input, activeKey);

  if (!existing) {
    return createActiveLock(tx, input, {
      activeKey,
      expiresAt,
      now,
      outcome: "created",
    });
  }

  const existingLock = toSectionLockResponse(existing);

  if (!canAcquireLock({
    existing: {
      userId: existing.userId,
      expiresAt: existingLock.expiresAt,
      status: existingLock.status,
    },
    requesterUserId: input.userId,
    now: now.toISOString(),
  })) {
    throw new SectionLockConflictError(existingLock);
  }

  if (existing.userId === input.userId) {
    const lock = await tx.sectionLock.update({
      where: { id: existing.id },
      data: {
        userId: input.userId,
        status: "active",
        activeKey,
        expiresAt,
        lastHeartbeatAt: now,
      },
    });

    return {
      lock: toSectionLockResponse(lock),
      outcome: "renewed",
    };
  }

  await tx.sectionLock.updateMany({
    where: {
      id: existing.id,
      status: "active",
      expiresAt: { lte: now },
    },
    data: {
      status: "expired",
      activeKey: null,
    },
  });

  return createActiveLock(tx, input, {
    activeKey,
    expiresAt,
    now,
    outcome: "replaced_expired",
  });
}

function getActiveLockKey(input: Pick<
  AcquireSectionLockInput,
  "documentId" | "branchId" | "sectionId"
>) {
  return `${input.documentId}:${input.branchId}:${input.sectionId}`;
}

async function findActiveLock(
  tx: SectionLockPrismaClient,
  input: Pick<AcquireSectionLockInput, "documentId" | "branchId" | "sectionId">,
  activeKey: string,
) {
  return tx.sectionLock.findFirst({
    where: {
      OR: [
        { activeKey },
        {
          documentId: input.documentId,
          branchId: input.branchId,
          sectionId: input.sectionId,
          status: "active",
        },
      ],
    },
    orderBy: { updatedAt: "desc" },
  });
}

async function createActiveLock(
  tx: SectionLockPrismaClient,
  input: AcquireSectionLockInput,
  options: {
    activeKey: string;
    expiresAt: Date;
    now: Date;
    outcome: CreateActiveLockOutcome;
  },
): Promise<AcquireSectionLockResult> {
  const lock = await tx.sectionLock.create({
    data: {
      documentId: input.documentId,
      branchId: input.branchId,
      sectionId: input.sectionId,
      userId: input.userId,
      status: "active",
      activeKey: options.activeKey,
      expiresAt: options.expiresAt,
      lastHeartbeatAt: options.now,
    },
  });

  return {
    lock: toSectionLockResponse(lock),
    outcome: options.outcome,
  };
}

async function resolveConcurrentCreate(
  input: AcquireSectionLockInput,
  cause: unknown,
): Promise<AcquireSectionLockResult> {
  return prisma.$transaction(async (tx) => {
    const now = input.now ?? new Date();
    const expiresAt = new Date(nextLockExpiry(now, input.ttlMs));
    const activeKey = getActiveLockKey(input);
    const existing = await findActiveLock(tx, input, activeKey);
    if (!existing) {
      throw cause;
    }

    if (!canAcquireLock({
      existing: {
        userId: existing.userId,
        expiresAt: existing.expiresAt.toISOString(),
        status: toSectionLockStatus(existing.status),
      },
      requesterUserId: input.userId,
      now: now.toISOString(),
    })) {
      throw new SectionLockConflictError(toSectionLockResponse(existing));
    }

    if (existing.userId === input.userId) {
      const lock = await tx.sectionLock.update({
        where: { id: existing.id },
        data: {
          userId: input.userId,
          status: "active",
          activeKey,
          expiresAt,
          lastHeartbeatAt: now,
        },
      });

      return {
        lock: toSectionLockResponse(lock),
        outcome: "renewed",
      };
    }

    await tx.sectionLock.updateMany({
      where: {
        id: existing.id,
        status: "active",
        expiresAt: { lte: now },
      },
      data: {
        status: "expired",
        activeKey: null,
      },
    });

    return createActiveLock(tx, input, {
      activeKey,
      expiresAt,
      now,
      outcome: "replaced_expired",
    });
  });
}

function isActiveKeyUniqueConstraintError(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) {
    return false;
  }

  if (error.code !== "P2002") {
    return false;
  }

  const target = "meta" in error
    && error.meta
    && typeof error.meta === "object"
    && "target" in error.meta
    ? error.meta.target
    : null;

  if (!target) {
    return true;
  }

  return Array.isArray(target)
    ? target.includes("activeKey")
    : String(target).includes("activeKey");
}

function toSectionLockResponse(lock: PersistedSectionLock): SectionLockResponse {
  return {
    id: lock.id,
    documentId: lock.documentId,
    branchId: lock.branchId,
    sectionId: lock.sectionId,
    userId: lock.userId,
    status: toSectionLockStatus(lock.status),
    expiresAt: lock.expiresAt.toISOString(),
  };
}

function toSectionLockStatus(status: string): SectionLockStatus {
  if (status === "released" || status === "expired") {
    return status;
  }

  return "active";
}
