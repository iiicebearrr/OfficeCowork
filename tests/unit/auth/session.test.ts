import { beforeEach, describe, expect, it, vi } from "vitest";
import { cookies, headers } from "next/headers";

const cookieStore = vi.hoisted(() => {
  const values = new Map<string, string>();

  return {
    values,
    clear() {
      values.clear();
    },
  };
});

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const value = cookieStore.values.get(name);
      return value ? { name, value } : undefined;
    },
    set: (name: string, value: string) => {
      cookieStore.values.set(name, value);
    },
    delete: (name: string) => {
      cookieStore.values.delete(name);
    },
  })),
  headers: vi.fn(),
}));

const mockedHeaders = vi.mocked(headers);

function mockHeaderUser(value: string | null) {
  mockedHeaders.mockResolvedValue({
    get: (name: string) => (
      name.toLowerCase() === "x-officecowork-user-id" ? value : null
    ),
  } as Awaited<ReturnType<typeof headers>>);
}

beforeEach(() => {
  vi.unstubAllEnvs();
  cookieStore.clear();
  vi.mocked(cookies).mockClear();
  mockedHeaders.mockReset();
  mockHeaderUser(null);
});

describe("session cookies", () => {
  it("sets, reads, and clears the OfficeCowork session cookie", async () => {
    const {
      OFFICECOWORK_SESSION_COOKIE,
      clearSessionUserId,
      getSessionUserId,
      setSessionUserId,
    } = await import("@/src/lib/auth/session");

    await setSessionUserId(" user_1 ");
    expect(cookieStore.values.get(OFFICECOWORK_SESSION_COOKIE)).toBe("user_1");
    await expect(getSessionUserId()).resolves.toBe("user_1");

    await clearSessionUserId();
    await expect(getSessionUserId()).resolves.toBeNull();
  });
});

describe("getDevUserId", () => {
  it("prefers the authenticated session cookie over development headers", async () => {
    const { OFFICECOWORK_SESSION_COOKIE } = await import("@/src/lib/auth/session");
    const { getDevUserId } = await import("@/src/lib/auth/dev-session");

    cookieStore.values.set(OFFICECOWORK_SESSION_COOKIE, "cookie-user");
    mockHeaderUser("header-user");
    vi.stubEnv("DEV_USER_ID", "env-user");

    await expect(getDevUserId()).resolves.toBe("cookie-user");
  });

  it("falls back to the development header and env user when no session cookie exists", async () => {
    const { getDevUserId } = await import("@/src/lib/auth/dev-session");

    mockHeaderUser("  header-user  ");
    await expect(getDevUserId()).resolves.toBe("header-user");

    mockHeaderUser("   ");
    vi.stubEnv("DEV_USER_ID", "env-user");
    await expect(getDevUserId()).resolves.toBe("env-user");
  });
});
