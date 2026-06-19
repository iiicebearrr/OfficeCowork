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
