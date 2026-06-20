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
  return prisma.$transaction(async (tx) => (
    acquireSectionLockInTransaction(tx, input)
  ));
}

async function acquireSectionLockInTransaction(
  tx: SectionLockPrismaClient,
  input: AcquireSectionLockInput,
): Promise<AcquireSectionLockResult> {
  const now = input.now ?? new Date();
  const expiresAt = new Date(nextLockExpiry(now, input.ttlMs));
  const existing = await tx.sectionLock.findFirst({
    where: {
      documentId: input.documentId,
      branchId: input.branchId,
      sectionId: input.sectionId,
      status: "active",
    },
    orderBy: { updatedAt: "desc" },
  });

  if (!existing) {
    const lock = await tx.sectionLock.create({
      data: {
        documentId: input.documentId,
        branchId: input.branchId,
        sectionId: input.sectionId,
        userId: input.userId,
        status: "active",
        expiresAt,
        lastHeartbeatAt: now,
      },
    });

    return {
      lock: toSectionLockResponse(lock),
      outcome: "created",
    };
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

  const lock = await tx.sectionLock.update({
    where: { id: existing.id },
    data: {
      userId: input.userId,
      status: "active",
      expiresAt,
      lastHeartbeatAt: now,
    },
  });

  return {
    lock: toSectionLockResponse(lock),
    outcome: existing.userId === input.userId ? "renewed" : "replaced_expired",
  };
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
