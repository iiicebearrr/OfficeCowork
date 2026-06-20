import { recordAuditEvent } from "@/src/lib/admin/audit-service";
import { prisma } from "@/src/lib/prisma";

export class OrganizationServiceError extends Error {
  constructor(message: string, readonly status: 400 | 404 = 400) {
    super(message);
    this.name = "OrganizationServiceError";
  }
}

export async function createOrganization(input: {
  name: string;
  actorUserId?: string | null;
}) {
  const name = input.name.trim();

  if (!name) {
    throw new OrganizationServiceError("organization name is required");
  }

  const organization = await prisma.organization.create({
    data: { name },
  });

  await recordAuditEvent({
    organizationId: organization.id,
    userId: input.actorUserId ?? null,
    action: "organization.created",
    entityType: "organization",
    entityId: organization.id,
    metadata: { name: organization.name },
  });

  return organization;
}

export async function createTeam(input: {
  organizationId: string;
  name: string;
  actorUserId?: string | null;
}) {
  const organizationId = input.organizationId.trim();
  const name = input.name.trim();

  if (!organizationId) {
    throw new OrganizationServiceError("organizationId is required");
  }

  if (!name) {
    throw new OrganizationServiceError("team name is required");
  }

  const team = await prisma.team.create({
    data: {
      organizationId,
      name,
    },
  });

  await recordAuditEvent({
    organizationId,
    userId: input.actorUserId ?? null,
    action: "team.created",
    entityType: "team",
    entityId: team.id,
    metadata: { name: team.name },
  });

  return team;
}

export async function upsertUser(input: {
  id: string;
  email: string;
  name: string;
  actorUserId?: string | null;
}) {
  const id = input.id.trim();
  const email = input.email.trim();
  const name = input.name.trim();

  if (!id) {
    throw new OrganizationServiceError("user id is required");
  }

  if (!email) {
    throw new OrganizationServiceError("email is required");
  }

  if (!name) {
    throw new OrganizationServiceError("user name is required");
  }

  const user = await prisma.user.upsert({
    where: { id },
    update: { email, name },
    create: { id, email, name },
  });

  await recordAuditEvent({
    userId: input.actorUserId ?? null,
    action: "user.upserted",
    entityType: "user",
    entityId: user.id,
    metadata: {
      email: user.email,
      name: user.name,
    },
  });

  return user;
}

export async function assignUserToTeam(input: {
  teamId: string;
  userId: string;
  role?: string;
  actorUserId?: string | null;
}) {
  const teamId = input.teamId.trim();
  const userId = input.userId.trim();
  const role = input.role?.trim() || "member";

  if (!teamId) {
    throw new OrganizationServiceError("teamId is required");
  }

  if (!userId) {
    throw new OrganizationServiceError("userId is required");
  }

  const membership = await prisma.teamMembership.upsert({
    where: {
      teamId_userId: {
        teamId,
        userId,
      },
    },
    update: {
      role,
    },
    create: {
      teamId,
      userId,
      role,
    },
  });

  await recordAuditEvent({
    userId: input.actorUserId ?? null,
    action: "membership.assigned",
    entityType: "team_membership",
    entityId: membership.id,
    metadata: {
      teamId,
      memberUserId: userId,
      role,
    },
  });

  return membership;
}

export async function removeTeamMembership(
  membershipId: string,
  options: { actorUserId?: string | null } = {},
) {
  const id = membershipId.trim();

  if (!id) {
    throw new OrganizationServiceError("membershipId is required");
  }

  const membership = await prisma.teamMembership.delete({
    where: { id },
  });

  await recordAuditEvent({
    userId: options.actorUserId ?? null,
    action: "membership.removed",
    entityType: "team_membership",
    entityId: membership.id,
    metadata: {
      teamId: membership.teamId,
      memberUserId: membership.userId,
      role: membership.role,
    },
  });

  return membership;
}
