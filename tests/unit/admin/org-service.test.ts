import { beforeEach, describe, expect, it, vi } from "vitest";

const fakeDb = vi.hoisted(() => {
  const memberships: Array<{
    id: string;
    teamId: string;
    userId: string;
    role: string;
  }> = [];

  const prisma = {
    teamMembership: {
      upsert: vi.fn(async ({ where, update, create }) => {
        const existing = memberships.find((membership) => (
          membership.teamId === where.teamId_userId.teamId
          && membership.userId === where.teamId_userId.userId
        ));

        if (existing) {
          existing.role = update.role;
          return existing;
        }

        const membership = {
          id: `membership_${memberships.length + 1}`,
          teamId: create.teamId,
          userId: create.userId,
          role: create.role,
        };
        memberships.push(membership);
        return membership;
      }),
      delete: vi.fn(async ({ where }) => {
        const index = memberships.findIndex((membership) => membership.id === where.id);
        if (index === -1) {
          throw new Error("membership not found");
        }
        const [deleted] = memberships.splice(index, 1);
        return deleted;
      }),
    },
  };

  return {
    memberships,
    prisma,
    reset() {
      memberships.length = 0;
      prisma.teamMembership.upsert.mockClear();
      prisma.teamMembership.delete.mockClear();
    },
  };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

import {
  assignUserToTeam,
  removeTeamMembership,
} from "@/src/lib/admin/org-service";

beforeEach(() => {
  fakeDb.reset();
});

describe("organization user management service", () => {
  it("assigns an existing user to a team and updates the role on repeat assignment", async () => {
    await expect(assignUserToTeam({
      teamId: "team_1",
      userId: "user_1",
      role: "reviewer",
    })).resolves.toMatchObject({
      teamId: "team_1",
      userId: "user_1",
      role: "reviewer",
    });

    await expect(assignUserToTeam({
      teamId: "team_1",
      userId: "user_1",
      role: "admin",
    })).resolves.toMatchObject({
      teamId: "team_1",
      userId: "user_1",
      role: "admin",
    });
    expect(fakeDb.memberships).toHaveLength(1);
  });

  it("removes a team membership", async () => {
    fakeDb.memberships.push({
      id: "membership_1",
      teamId: "team_1",
      userId: "user_1",
      role: "member",
    });

    await expect(removeTeamMembership("membership_1")).resolves.toMatchObject({
      id: "membership_1",
    });
    expect(fakeDb.memberships).toEqual([]);
  });
});
