import { describe, expect, it } from "vitest";
import { canAcquireLock, isLockExpired, nextLockExpiry } from "@/src/lib/sections/locks";

describe("section locks", () => {
  it("allows owner to renew the same lock", () => {
    expect(canAcquireLock({
      existing: {
        userId: "u1",
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        status: "active",
      },
      requesterUserId: "u1",
      now: new Date().toISOString(),
    })).toBe(true);
  });

  it("blocks another user while active", () => {
    expect(canAcquireLock({
      existing: {
        userId: "u1",
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        status: "active",
      },
      requesterUserId: "u2",
      now: new Date().toISOString(),
    })).toBe(false);
  });

  it("treats past expiry as expired", () => {
    expect(isLockExpired({
      expiresAt: "2026-01-01T00:00:00.000Z",
      now: "2026-06-19T00:00:00.000Z",
    })).toBe(true);
  });

  it("defaults new locks to a 45 second expiry", () => {
    expect(nextLockExpiry(new Date("2026-06-19T00:00:00.000Z")))
      .toBe("2026-06-19T00:00:45.000Z");
  });

  it("uses an explicit ttl for new lock expiry", () => {
    expect(nextLockExpiry(new Date("2026-06-19T00:00:00.000Z"), 10_000))
      .toBe("2026-06-19T00:00:10.000Z");
  });
});
