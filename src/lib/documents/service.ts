import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";
import simpleGit from "simple-git";
import { recordAuditEvent } from "@/src/lib/admin/audit-service";
import { createInitialManifest } from "@/src/lib/content/manifest";
import { documentRepoPath } from "@/src/lib/content/paths";
import { documentManifestSchema } from "@/src/lib/domain/schemas";
import { DocumentRepo } from "@/src/lib/git/document-repo";
import { prisma } from "@/src/lib/prisma";
import { splitMarkdownIntoSectionInputs } from "./markdown-sections";

export class DocumentServiceError extends Error {
  constructor(message: string, readonly status: 400 | 404, options?: ErrorOptions) {
    super(message, options);
    this.name = "DocumentServiceError";
  }
}

export interface CreateDocumentFromMarkdownInput {
  organizationId: string;
  ownerUserId: string;
  title: string;
  markdown: string;
  folderId?: string | null;
}

export interface WorkbenchSection {
  id: string;
  title: string;
  level: number;
  filename: string;
  titlePath: string[];
  markdown: string;
}

export interface LoadedDocumentWorkbench {
  documentId: string;
  title: string;
  branch: {
    id: string;
    name: string;
    status: string;
  };
  selectedSectionId: string;
  sections: WorkbenchSection[];
}

export interface DocumentListItem {
  id: string;
  title: string;
  updatedAt: string;
  createdAt: string;
  editableBranch: {
    id: string;
    name: string;
    status: string;
  } | null;
  sectionCount: number;
}

const editBranchName = "draft";
const mainBranchName = "main";

export async function listDocuments(): Promise<DocumentListItem[]> {
  const documents = await prisma.document.findMany({
    where: { deletedAt: null },
    orderBy: { updatedAt: "desc" },
    include: {
      branches: { orderBy: { createdAt: "asc" } },
      _count: { select: { sections: true } },
    },
  });

  return documents.map((document) => {
    const editableBranch = selectEditableBranch(document.branches);

    return {
      id: document.id,
      title: document.title,
      createdAt: document.createdAt.toISOString(),
      updatedAt: document.updatedAt.toISOString(),
      editableBranch: editableBranch
        ? {
            id: editableBranch.id,
            name: editableBranch.name,
            status: editableBranch.status,
          }
        : null,
      sectionCount: document._count.sections,
    };
  });
}

export async function createDocumentFromMarkdown(input: CreateDocumentFromMarkdownInput) {
  const title = input.title.trim();
  const organizationId = input.organizationId.trim();
  const ownerUserId = input.ownerUserId.trim();
  const folderId = input.folderId?.trim() || null;

  if (!title) {
    throw new DocumentServiceError("title is required", 400);
  }

  if (!organizationId) {
    throw new DocumentServiceError("organizationId is required", 400);
  }

  if (!ownerUserId) {
    throw new DocumentServiceError("ownerUserId is required", 400);
  }

  const documentId = `doc_${randomUUID()}`;
  const repoPath = documentRepoPath(documentId);
  const sections = splitMarkdownIntoSectionInputs({
    title,
    markdown: input.markdown,
  });
  const manifest = createInitialManifest({
    documentId,
    title,
    sections,
  });
  const repo = new DocumentRepo(repoPath);

  try {
    await repo.init();
    await repo.writeFile("document.json", JSON.stringify(manifest, null, 2));

    await Promise.all(manifest.sections.map((section) => {
      const sectionInput = sections.find((candidate) => candidate.id === section.id);
      return repo.writeFile(
        path.join("sections", section.filename),
        sectionInput?.markdown ?? `# ${section.title}\n`,
      );
    }));

    const initialCommit = await repo.commit("Initial document import");
    await repo.createBranch(editBranchName);
    await repo.checkout(mainBranchName);

    const mainBranchId = `branch_${randomUUID()}`;
    const editBranchId = `branch_${randomUUID()}`;
    const document = await prisma.$transaction(async (tx) => {
      const createdDocument = await tx.document.create({
        data: {
          id: documentId,
          organizationId,
          folderId,
          title,
          repoPath,
          createdByUserId: ownerUserId,
        },
      });

      await tx.section.createMany({
        data: manifest.sections.map((section, index) => ({
          documentId,
          sectionId: section.id,
          title: section.title,
          level: section.level,
          filename: section.filename,
          titlePath: section.titlePath,
          orderIndex: index,
        })),
      });

      await tx.branch.createMany({
        data: [
          {
            id: mainBranchId,
            documentId,
            name: mainBranchName,
            ownerUserId,
            baseCommit: initialCommit,
            headCommit: initialCommit,
            status: "active",
          },
          {
            id: editBranchId,
            documentId,
            name: editBranchName,
            ownerUserId,
            baseCommit: initialCommit,
            headCommit: initialCommit,
            status: "active",
          },
        ],
      });

      return createdDocument;
    });

    await recordAuditEvent({
      organizationId,
      documentId: document.id,
      userId: ownerUserId,
      action: "document.created",
      entityType: "document",
      entityId: document.id,
      metadata: {
        title,
        sectionCount: manifest.sections.length,
        folderId,
      },
    });

    return {
      document,
      mainBranch: {
        id: mainBranchId,
        name: mainBranchName,
      },
      editBranch: {
        id: editBranchId,
        name: editBranchName,
      },
    };
  } catch (error) {
    await rm(repoPath, { recursive: true, force: true });
    throw error;
  }
}

export async function loadDocumentWorkbench(
  documentId: string,
): Promise<LoadedDocumentWorkbench | null> {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      branches: { orderBy: { createdAt: "asc" } },
      sections: { orderBy: { orderIndex: "asc" } },
    },
  });

  if (!document || document.deletedAt) {
    return null;
  }

  const branch = await ensureEditableBranch(document);
  if (!branch) {
    throw new DocumentServiceError("Document has no editable branch", 404);
  }

  const manifest = documentManifestSchema.parse(
    JSON.parse(await readGitText(document.repoPath, branch.name, "document.json")),
  );
  const sections = await Promise.all(manifest.sections.map(async (section) => ({
    id: section.id,
    title: section.title,
    level: section.level,
    filename: section.filename,
    titlePath: section.titlePath,
    markdown: await readGitText(
      document.repoPath,
      branch.name,
      path.posix.join("sections", section.filename),
    ),
  })));

  return {
    documentId: document.id,
    title: document.title,
    branch: {
      id: branch.id,
      name: branch.name,
      status: branch.status,
    },
    selectedSectionId: sections[0]?.id ?? "",
    sections,
  };
}

function selectEditableBranch<TBranch extends { id: string; name: string; status: string }>(
  branches: TBranch[],
) {
  return branches.find((branch) => (
    branch.name === editBranchName && isEditableBranchStatus(branch.status)
  ))
    ?? branches.find((branch) => (
      branch.name !== mainBranchName && isEditableBranchStatus(branch.status)
    ))
    ?? null;
}

async function ensureEditableBranch(document: {
  id: string;
  repoPath: string;
  createdByUserId: string | null;
  branches: Array<{
    id: string;
    name: string;
    status: string;
    headCommit: string | null;
    ownerUserId: string;
  }>;
}) {
  const existing = selectEditableBranch(document.branches);
  if (existing) {
    return existing;
  }

  const mainBranch = document.branches.find((branch) => branch.name === mainBranchName);
  if (!mainBranch) {
    return null;
  }

  const repo = new DocumentRepo(document.repoPath);
  const branchName = `${editBranchName}-${randomUUID().slice(0, 8)}`;
  await repo.checkout(mainBranchName);
  await repo.createBranch(branchName);
  const headCommit = await repo.headCommit();

  return prisma.branch.create({
    data: {
      id: `branch_${randomUUID()}`,
      documentId: document.id,
      name: branchName,
      ownerUserId: document.createdByUserId ?? mainBranch.ownerUserId,
      baseCommit: mainBranch.headCommit ?? headCommit,
      headCommit,
      status: "active",
    },
  });
}

function isEditableBranchStatus(status: string) {
  return status === "active" || status === "review";
}

async function readGitText(repoPath: string, branchName: string, filePath: string) {
  return simpleGit(repoPath).raw(["show", `${branchName}:${filePath}`]);
}
