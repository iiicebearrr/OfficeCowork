import { beforeEach, describe, expect, it, vi } from "vitest";
import { headers } from "next/headers";
import { POST } from "@/app/api/locks/route";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { canAcquireLock, isLockExpired, nextLockExpiry } from "@/src/lib/sections/locks";

vi.mock("next/headers", () => ({
  headers: vi.fn(),
}));

const mockedHeaders = vi.mocked(headers);

function mockUserHeader(value: string | null) {
  mockedHeaders.mockResolvedValue({
    get: (name: string) => (
      name.toLowerCase() === "x-officecowork-user-id" ? value : null
    ),
  } as Awaited<ReturnType<typeof headers>>);
}

beforeEach(() => {
  vi.unstubAllEnvs();
  mockedHeaders.mockReset();
  mockUserHeader("dev-user-admin");
});

describe("section locks", () => {
  it("allows acquiring when no lock exists", () => {
    expect(canAcquireLock({
      existing: null,
      requesterUserId: "u1",
      now: "2026-06-19T00:00:00.000Z",
    })).toBe(true);
  });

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

  it("allows takeover of a released lock", () => {
    expect(canAcquireLock({
      existing: {
        userId: "u1",
        expiresAt: "2026-06-19T00:01:00.000Z",
        status: "released",
      },
      requesterUserId: "u2",
      now: "2026-06-19T00:00:00.000Z",
    })).toBe(true);
  });

  it("allows takeover of an expired active lock", () => {
    expect(canAcquireLock({
      existing: {
        userId: "u1",
        expiresAt: "2026-06-19T00:00:00.000Z",
        status: "active",
      },
      requesterUserId: "u2",
      now: "2026-06-19T00:01:00.000Z",
    })).toBe(true);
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

describe("getDevUserId", () => {
  it("trims the dev user header", async () => {
    mockUserHeader("  u1  ");

    await expect(getDevUserId()).resolves.toBe("u1");
  });

  it("falls back when the dev user header is blank", async () => {
    vi.stubEnv("DEV_USER_ID", "env-user");
    mockUserHeader("   ");

    await expect(getDevUserId()).resolves.toBe("env-user");
  });
});

describe("POST /api/locks", () => {
  it.each([
    [{ branchId: "branch_1", sectionId: "sec_1" }],
    [{ documentId: "", branchId: "branch_1", sectionId: "sec_1" }],
    [{ documentId: "doc_1", branchId: "   ", sectionId: "sec_1" }],
    [{ documentId: "doc_1", branchId: "branch_1", sectionId: 12 }],
  ])("returns 400 for invalid lock body %#", async (body) => {
    const response = await POST(new Request("http://localhost/api/locks", {
      method: "POST",
      body: JSON.stringify(body),
    }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "documentId, branchId, and sectionId are required",
    });
  });

  it("returns 400 for invalid JSON", async () => {
    const response = await POST(new Request("http://localhost/api/locks", {
      method: "POST",
      body: "{",
    }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "documentId, branchId, and sectionId are required",
    });
  });
});
