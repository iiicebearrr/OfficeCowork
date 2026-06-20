import { beforeEach, describe, expect, it, vi } from "vitest";

const fakeDb = vi.hoisted(() => {
  const memberships: Array<{
    id: string;
    teamId: string;
    userId: string;
    role: string;
  }> = [];

  const prisma = {
    organization: {
      create: vi.fn(async ({ data }) => ({
        id: `org_${data.name}`,
        name: data.name,
      })),
    },
    team: {
      create: vi.fn(async ({ data }) => ({
        id: `team_${data.name}`,
        organizationId: data.organizationId,
        name: data.name,
      })),
    },
    user: {
      upsert: vi.fn(async ({ where, update, create }) => ({
        id: where.id,
        email: update.email ?? create.email,
        name: update.name ?? create.name,
      })),
    },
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
    auditEvent: {
      create: vi.fn(async ({ data }) => ({
        id: `audit_${data.entityId}`,
        ...data,
        createdAt: new Date("2026-06-20T00:00:00.000Z"),
      })),
    },
  };

  return {
    memberships,
    prisma,
    reset() {
      memberships.length = 0;
      prisma.organization.create.mockClear();
      prisma.team.create.mockClear();
      prisma.user.upsert.mockClear();
      prisma.teamMembership.upsert.mockClear();
      prisma.teamMembership.delete.mockClear();
      prisma.auditEvent.create.mockClear();
    },
  };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

import {
  assignUserToTeam,
  createOrganization,
  createTeam,
  upsertUser,
  removeTeamMembership,
} from "@/src/lib/admin/org-service";

beforeEach(() => {
  fakeDb.reset();
});

describe("organization user management service", () => {
  it("creates an organization and records an audit event", async () => {
    await expect(createOrganization({
      name: "Acme",
      actorUserId: "admin_1",
    })).resolves.toMatchObject({
      id: "org_Acme",
      name: "Acme",
    });

    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "admin_1",
        action: "organization.created",
        entityType: "organization",
        entityId: "org_Acme",
      }),
    });
  });

  it("creates a team and records an audit event", async () => {
    await expect(createTeam({
      organizationId: "org_1",
      name: "Legal",
      actorUserId: "admin_1",
    })).resolves.toMatchObject({
      id: "team_Legal",
      organizationId: "org_1",
      name: "Legal",
    });

    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "org_1",
        userId: "admin_1",
        action: "team.created",
        entityType: "team",
        entityId: "team_Legal",
      }),
    });
  });

  it("upserts a user and records an audit event", async () => {
    await expect(upsertUser({
      id: "user_1",
      email: "user@example.test",
      name: "User One",
      actorUserId: "admin_1",
    })).resolves.toMatchObject({
      id: "user_1",
      email: "user@example.test",
      name: "User One",
    });

    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "admin_1",
        action: "user.upserted",
        entityType: "user",
        entityId: "user_1",
      }),
    });
  });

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
    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "membership.assigned",
        entityType: "team_membership",
        entityId: "membership_1",
      }),
    });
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
    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "membership.removed",
        entityType: "team_membership",
        entityId: "membership_1",
      }),
    });
  });
});
