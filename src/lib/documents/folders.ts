import { prisma } from "@/src/lib/prisma";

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
}

export interface DocumentDirectoryFolder {
  id: string;
  name: string;
  parentId: string | null;
  documentCount: number;
  childCount: number;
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

  return prisma.documentFolder.create({
    data: {
      organizationId,
      parentId,
      name,
      createdByUserId,
    },
  });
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
      orderBy: [{ parentId: "asc" }, { name: "asc" }],
      include: {
        _count: {
          select: {
            documents: true,
            children: true,
          },
        },
      },
    }),
    prisma.document.findMany({
      where: { organizationId },
      orderBy: { updatedAt: "desc" },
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
      createdAt: folder.createdAt.toISOString(),
      updatedAt: folder.updatedAt.toISOString(),
    })),
    documents: documents.map((document) => ({
      id: document.id,
      title: document.title,
      folderId: document.folderId,
      folderName: document.folder?.name ?? null,
      createdAt: document.createdAt.toISOString(),
      updatedAt: document.updatedAt.toISOString(),
      sectionCount: document._count.sections,
      editableBranch: selectEditableBranch(document.branches),
    })),
  };
}

export async function moveDocumentToFolder(input: MoveDocumentToFolderInput) {
  const documentId = input.documentId.trim();
  const folderId = input.folderId?.trim() || null;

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

  return prisma.document.update({
    where: { id: documentId },
    data: { folderId },
  });
}

function selectEditableBranch(
  branches: Array<{ id: string; name: string; status: string }>,
) {
  const branch = branches.find((candidate) => (
    candidate.name === "draft" && candidate.status !== "closed"
  ))
    ?? branches.find((candidate) => (
      candidate.name !== "main" && candidate.status !== "closed"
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
