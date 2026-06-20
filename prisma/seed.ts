import { rm } from "node:fs/promises";
import { prisma } from "@/src/lib/prisma";
import { createInitialManifest } from "@/src/lib/content/manifest";
import { documentRepoPath } from "@/src/lib/content/paths";
import { DocumentRepo } from "@/src/lib/git/document-repo";

const demoDocumentId = "demo";
const demoDraftBranchId = "draft";
const demoMainBranchId = "main";

const demoSections = [
  {
    id: "sec_1",
    title: "Overview",
    level: 1,
    markdown: "# 1. Overview\n\nThis demo document is split into version-controlled Markdown sections.\n",
  },
  {
    id: "sec_2",
    title: "Agreement",
    level: 1,
    markdown: "## 2. Agreement\n\nCore commercial terms are maintained as Markdown and rendered back to Office previews.\n",
  },
  {
    id: "sec_2_1",
    title: "Term",
    level: 2,
    markdown: `## 2. Agreement

### 2.1 Term

This Agreement shall commence on the **Effective Date** and shall continue for an initial term of **twelve (12) months** (the "**Initial Term**"), unless earlier terminated in accordance with Section 2.3.

The term may be extended for successive renewal periods of **twelve (12) months** each, upon mutual written agreement of the parties.

> Renewal is not automatic and is subject to mutual agreement and applicable pricing.

### 2.2 Renewal

Either party may request renewal no later than **thirty (30) days** prior to the end of the then-current term.
`,
  },
];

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

  const demoRepoPath = await seedDemoWorkspace();

  await prisma.document.deleteMany({
    where: { id: demoDocumentId },
  });

  const document = await prisma.document.create({
    data: {
      id: demoDocumentId,
      organizationId: organization.id,
      title: "Demo Agreement",
      repoPath: demoRepoPath,
      createdByUserId: userId,
    },
  });

  const manifest = createInitialManifest({
    documentId: demoDocumentId,
    title: document.title,
    sections: demoSections,
  });

  await prisma.section.createMany({
    data: manifest.sections.map((section, index) => ({
      documentId: document.id,
      sectionId: section.id,
      title: section.title,
      level: section.level,
      filename: section.filename,
      titlePath: section.titlePath,
      orderIndex: index,
    })),
  });

  const initialCommit = await currentHeadCommit(demoRepoPath);

  await prisma.branch.createMany({
    data: [
      {
        id: demoMainBranchId,
        documentId: document.id,
        name: "main",
        ownerUserId: userId,
        baseCommit: initialCommit,
        headCommit: initialCommit,
        status: "active",
      },
      {
        id: demoDraftBranchId,
        documentId: document.id,
        name: "draft",
        ownerUserId: userId,
        baseCommit: initialCommit,
        headCommit: initialCommit,
        status: "active",
      },
    ],
  });

  console.log(`Seeded ${organization.name}, ${userId}, and demo document ${document.id}`);
}

async function seedDemoWorkspace() {
  const repoPath = documentRepoPath(demoDocumentId);
  await rm(repoPath, { recursive: true, force: true });

  const repo = new DocumentRepo(repoPath);
  const manifest = createInitialManifest({
    documentId: demoDocumentId,
    title: "Demo Agreement",
    sections: demoSections,
  });

  await repo.init();
  await repo.writeFile("document.json", JSON.stringify(manifest, null, 2));

  await Promise.all(manifest.sections.map((section) => {
    const source = demoSections.find((candidate) => candidate.id === section.id);
    return repo.writeFile(
      `sections/${section.filename}`,
      source?.markdown ?? `# ${section.title}\n`,
    );
  }));

  await repo.commit("Initial demo import");
  await repo.createBranch(demoDraftBranchId);
  await repo.checkout(demoMainBranchId);

  return repoPath;
}

async function currentHeadCommit(repoPath: string) {
  const { default: simpleGit } = await import("simple-git");
  return (await simpleGit(repoPath).raw(["rev-parse", "HEAD"])).trim();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
