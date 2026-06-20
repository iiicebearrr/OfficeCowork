import { rm } from "node:fs/promises";
import { documentRepoPath } from "@/src/lib/content/paths";
import { prisma } from "@/src/lib/prisma";

async function main() {
  const userId = process.env.DEV_USER_ID ?? "dev-user-admin";

  const organization = await prisma.organization.upsert({
    where: { id: "dev-org" },
    update: {},
    create: {
      id: "dev-org",
      name: "OfficeCowork Dev",
    },
  });

  await prisma.user.upsert({
    where: { id: userId },
    update: {},
    create: {
      id: userId,
      email: "admin@officecowork.local",
      name: "OfficeCowork Admin",
    },
  });

  const adminTeam = await prisma.team.upsert({
    where: {
      id: "dev-team-admins",
    },
    update: {
      organizationId: organization.id,
      name: "Administrators",
    },
    create: {
      id: "dev-team-admins",
      organizationId: organization.id,
      name: "Administrators",
    },
  });

  await prisma.teamMembership.upsert({
    where: {
      teamId_userId: {
        teamId: adminTeam.id,
        userId,
      },
    },
    update: {
      role: "admin",
    },
    create: {
      teamId: adminTeam.id,
      userId,
      role: "admin",
    },
  });

  await prisma.document.deleteMany({
    where: { id: "demo" },
  });
  await rm(documentRepoPath("demo"), { recursive: true, force: true });

  console.log(`Seeded ${organization.name}, ${adminTeam.name}, and ${userId}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
