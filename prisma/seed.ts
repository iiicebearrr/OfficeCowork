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

  await prisma.document.deleteMany({
    where: { id: "demo" },
  });
  await rm(documentRepoPath("demo"), { recursive: true, force: true });

  console.log(`Seeded ${organization.name} and ${userId}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
