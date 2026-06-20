import { prisma } from "@/src/lib/prisma";

export class OrganizationServiceError extends Error {
  constructor(message: string, readonly status: 400 | 404 = 400) {
    super(message);
    this.name = "OrganizationServiceError";
  }
}

export async function assignUserToTeam(input: {
  teamId: string;
  userId: string;
  role?: string;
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

  return prisma.teamMembership.upsert({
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
}

export async function removeTeamMembership(membershipId: string) {
  const id = membershipId.trim();

  if (!id) {
    throw new OrganizationServiceError("membershipId is required");
  }

  return prisma.teamMembership.delete({
    where: { id },
  });
}
