import path from "node:path";
import simpleGit from "simple-git";
import { prisma } from "@/src/lib/prisma";
import { recordAuditEvent } from "@/src/lib/admin/audit-service";
import { documentManifestSchema } from "@/src/lib/domain/schemas";

export class DocumentFolderError extends Error {
  constructor(message: string, readonly status: 400 | 404 = 400) {
    super(message);
    this.name = "DocumentFolderError";
  }
}

export interface CreateDocumentFolderInput {
  organizationId: string;
  createdByUserId: string;
  name: string;
  parentId?: string | null;
}

export interface MoveDocumentToFolderInput {
  documentId: string;
  folderId?: string | null;
  sortOrder?: number | null;
}

export interface MoveDocumentFolderInput {
  folderId: string;
  parentId?: string | null;
  sortOrder?: number | null;
  actorUserId?: string | null;
}

export interface DocumentDirectoryFolder {
  id: string;
  name: string;
  parentId: string | null;
  documentCount: number;
  childCount: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDirectoryDocument {
  id: string;
  title: string;
  folderId: string | null;
  folderName: string | null;
  createdAt: string;
  updatedAt: string;
  sectionCount: number;
  wordCount: number;
  sortOrder: number;
  preview: {
    branchName: string | null;
    text: string;
    isEmpty: boolean;
  };
  editableBranch: {
    id: string;
    name: string;
    status: string;
  } | null;
}

export interface DocumentDirectory {
  folders: DocumentDirectoryFolder[];
  documents: DocumentDirectoryDocument[];
}

export async function createDocumentFolder(input: CreateDocumentFolderInput) {
  const organizationId = input.organizationId.trim();
  const createdByUserId = input.createdByUserId.trim();
  const name = input.name.trim();
  const parentId = input.parentId?.trim() || null;

  if (!organizationId) {
    throw new DocumentFolderError("organizationId is required");
  }

  if (!createdByUserId) {
    throw new DocumentFolderError("createdByUserId is required");
  }

  if (!name) {
    throw new DocumentFolderError("folder name is required");
  }

  if (parentId) {
    const parent = await prisma.documentFolder.findFirst({
      where: {
        id: parentId,
        organizationId,
      },
    });

    if (!parent) {
      throw new DocumentFolderError("parent folder not found", 404);
    }
  }

  const folder = await prisma.documentFolder.create({
    data: {
      organizationId,
      parentId,
      name,
      createdByUserId,
    },
  });

  await recordAuditEvent({
    organizationId,
    userId: createdByUserId,
    action: "folder.created",
    entityType: "document_folder",
    entityId: folder.id,
    metadata: {
      name: folder.name,
      parentId: folder.parentId,
    },
  });

  return folder;
}

export async function listDocumentDirectory(input: {
  organizationId: string;
}): Promise<DocumentDirectory> {
  const organizationId = input.organizationId.trim();

  if (!organizationId) {
    throw new DocumentFolderError("organizationId is required");
  }

  const [folders, documents] = await Promise.all([
    prisma.documentFolder.findMany({
      where: { organizationId },
      orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }, { name: "asc" }, { id: "asc" }],
      include: {
        _count: {
          select: {
            documents: { where: { deletedAt: null } },
            children: true,
          },
        },
      },
    }),
    prisma.document.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: [{ folderId: "asc" }, { sortOrder: "asc" }, { title: "asc" }, { id: "asc" }],
      include: {
        folder: {
          select: {
            id: true,
            name: true,
          },
        },
        branches: { orderBy: { createdAt: "asc" } },
        _count: { select: { sections: true } },
      },
    }),
  ]);

  return {
    folders: folders.map((folder) => ({
      id: folder.id,
      name: folder.name,
      parentId: folder.parentId,
      documentCount: folder._count.documents,
      childCount: folder._count.children,
      sortOrder: folder.sortOrder,
      createdAt: folder.createdAt.toISOString(),
      updatedAt: folder.updatedAt.toISOString(),
    })),
    documents: await Promise.all(documents.map(async (document) => {
      const snapshot = await readDocumentContent(document);
      return {
        id: document.id,
        title: document.title,
        folderId: document.folderId,
        folderName: document.folder?.name ?? null,
        createdAt: document.createdAt.toISOString(),
        updatedAt: document.updatedAt.toISOString(),
        sectionCount: document._count.sections,
        wordCount: countMarkdownWords(snapshot.markdown),
        sortOrder: document.sortOrder,
        preview: buildDocumentPreview(snapshot),
        editableBranch: selectEditableBranch(document.branches),
      };
    })),
  };
}

export async function moveDocumentToFolder(input: MoveDocumentToFolderInput) {
  const documentId = input.documentId.trim();
  const folderId = input.folderId?.trim() || null;
  const sortOrder = normalizeSortOrder(input.sortOrder);

  if (!documentId) {
    throw new DocumentFolderError("documentId is required");
  }

  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      organizationId: true,
    },
  });

  if (!document) {
    throw new DocumentFolderError("document not found", 404);
  }

  if (folderId) {
    const folder = await prisma.documentFolder.findFirst({
      where: {
        id: folderId,
        organizationId: document.organizationId,
      },
    });

    if (!folder) {
      throw new DocumentFolderError("folder not found", 404);
    }
  }

  const updatedDocument = await prisma.document.update({
    where: { id: documentId },
    data: {
      folderId,
      ...(sortOrder === null ? {} : { sortOrder }),
    },
  });

  await recordAuditEvent({
    organizationId: document.organizationId,
    documentId: document.id,
    action: "document.moved",
    entityType: "document",
    entityId: document.id,
    metadata: { folderId, sortOrder },
  });

  return updatedDocument;
}

export async function moveDocumentFolder(input: MoveDocumentFolderInput) {
  const folderId = input.folderId.trim();
  const parentId = input.parentId?.trim() || null;
  const actorUserId = input.actorUserId?.trim() || undefined;
  const sortOrder = normalizeSortOrder(input.sortOrder);

  if (!folderId) {
    throw new DocumentFolderError("folderId is required");
  }

  if (parentId === folderId) {
    throw new DocumentFolderError("folder cannot be moved into itself");
  }

  const folder = await prisma.documentFolder.findFirst({
    where: { id: folderId },
  });

  if (!folder) {
    throw new DocumentFolderError("folder not found", 404);
  }

  if (parentId) {
    const parent = await prisma.documentFolder.findFirst({
      where: {
        id: parentId,
        organizationId: folder.organizationId,
      },
    });

    if (!parent) {
      throw new DocumentFolderError("parent folder not found", 404);
    }
  }

  const folders = await prisma.documentFolder.findMany({
    where: { organizationId: folder.organizationId },
  });

  if (parentId && createsFolderCycle(folderId, parentId, folders)) {
    throw new DocumentFolderError("folder cannot be moved into its descendant");
  }

  const updatedFolder = await prisma.documentFolder.update({
    where: { id: folderId },
    data: {
      parentId,
      ...(sortOrder === null ? {} : { sortOrder }),
    },
  });

  await recordAuditEvent({
    organizationId: folder.organizationId,
    userId: actorUserId,
    action: "folder.moved",
    entityType: "document_folder",
    entityId: folder.id,
    metadata: { parentId, sortOrder },
  });

  return updatedFolder;
}

function selectEditableBranch(
  branches: Array<{ id: string; name: string; status: string }>,
) {
  const branch = branches.find((candidate) => (
    candidate.name === "draft" && isEditableBranchStatus(candidate.status)
  ))
    ?? branches.find((candidate) => (
      candidate.name !== "main" && isEditableBranchStatus(candidate.status)
    ))
    ?? null;

  return branch
    ? {
        id: branch.id,
        name: branch.name,
        status: branch.status,
      }
      : null;
}

function isEditableBranchStatus(status: string) {
  return status === "active" || status === "review";
}

function normalizeSortOrder(sortOrder: number | null | undefined) {
  if (typeof sortOrder !== "number" || !Number.isFinite(sortOrder)) {
    return null;
  }

  return Math.max(0, Math.trunc(sortOrder));
}

function createsFolderCycle(
  folderId: string,
  parentId: string,
  folders: Array<{ id: string; parentId: string | null }>,
) {
  const parentById = new Map(folders.map((folder) => [folder.id, folder.parentId]));
  let currentParentId: string | null | undefined = parentId;

  while (currentParentId) {
    if (currentParentId === folderId) {
      return true;
    }

    currentParentId = parentById.get(currentParentId);
  }

  return false;
}

async function readDocumentContent(document: {
  repoPath?: string | null;
  branches: Array<{ id: string; name: string; status: string }>;
}) {
  const branch = selectReadableBranch(document.branches);

  if (!document.repoPath || !branch) {
    return { branchName: branch?.name ?? null, markdown: "" };
  }

  try {
    const manifest = documentManifestSchema.parse(
      JSON.parse(await readGitText(document.repoPath, branch.name, "document.json")),
    );
    const sections = await Promise.all(manifest.sections.map((section) => (
      readGitText(document.repoPath ?? "", branch.name, path.posix.join("sections", section.filename))
    )));

    return { branchName: branch.name, markdown: sections.join("\n\n") };
  } catch {
    return { branchName: branch.name, markdown: "" };
  }
}

function selectReadableBranch(branches: Array<{ id: string; name: string; status: string }>) {
  return selectEditableBranch(branches)
    ?? branches.find((candidate) => candidate.name === "main")
    ?? branches[0]
    ?? null;
}

function buildDocumentPreview(snapshot: { branchName: string | null; markdown: string }) {
  const text = summarizeMarkdown(snapshot.markdown);
  return {
    branchName: snapshot.branchName,
    text,
    isEmpty: text.length === 0,
  };
}

function summarizeMarkdown(markdown: string) {
  const readable = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*]\([^)]+\)/g, " ")
    .replace(/\[([^\]]+)]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/[*_~]/g, "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  if (readable.length <= 900) {
    return readable;
  }

  const excerpt = readable.slice(0, 900);
  const sentenceBoundary = Math.max(
    excerpt.lastIndexOf("."),
    excerpt.lastIndexOf("。"),
    excerpt.lastIndexOf("!"),
    excerpt.lastIndexOf("?"),
    excerpt.lastIndexOf("\n\n"),
  );
  const endIndex = sentenceBoundary > 540 ? sentenceBoundary + 1 : 900;
  return `${readable.slice(0, endIndex).trim()}...`;
}

function countMarkdownWords(markdown: string) {
  const cjkCount = markdown.match(/[\u3400-\u9fff]/g)?.length ?? 0;
  const latinCount = markdown
    .replace(/[\u3400-\u9fff]/g, " ")
    .match(/[A-Za-z0-9_]+(?:[-'][A-Za-z0-9_]+)*/g)?.length ?? 0;

  return cjkCount + latinCount;
}

async function readGitText(repoPath: string, branchName: string, filePath: string) {
  return simpleGit(repoPath).raw(["show", `${branchName}:${filePath}`]);
}
