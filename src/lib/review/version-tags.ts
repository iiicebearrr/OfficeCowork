import { recordAuditEvent } from "@/src/lib/admin/audit-service";
import { DocumentRepo } from "@/src/lib/git/document-repo";
import { prisma } from "@/src/lib/prisma";

export class VersionTagError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 = 400) {
    super(message);
    this.name = "VersionTagError";
  }
}

export interface VersionTagListItem {
  id: string;
  tagName: string;
  commitHash: string;
  releaseNotes: string | null;
  createdAt: string;
  createdBy: string;
}

export async function listVersionTags(documentId: string): Promise<VersionTagListItem[]> {
  const normalizedDocumentId = documentId.trim();
  if (!normalizedDocumentId) {
    throw new VersionTagError("documentId is required");
  }

  const tags = await prisma.versionTag.findMany({
    where: { documentId: normalizedDocumentId },
    orderBy: { createdAt: "desc" },
    include: {
      createdBy: {
        select: {
          name: true,
          email: true,
        },
      },
    },
  });

  return tags.map((tag) => ({
    id: tag.id,
    tagName: tag.tagName,
    commitHash: tag.commitHash,
    releaseNotes: tag.releaseNotes,
    createdAt: tag.createdAt.toISOString(),
    createdBy: tag.createdBy.name || tag.createdBy.email,
  }));
}

export async function createVersionTag(input: {
  documentId: string;
  tagName: string;
  createdByUserId: string;
  releaseNotes?: string | null;
}) {
  const documentId = input.documentId.trim();
  const tagName = input.tagName.trim();
  const createdByUserId = input.createdByUserId.trim();

  if (!documentId) {
    throw new VersionTagError("documentId is required");
  }

  if (!tagName) {
    throw new VersionTagError("tagName is required");
  }

  if (!createdByUserId) {
    throw new VersionTagError("createdByUserId is required");
  }

  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      organizationId: true,
      repoPath: true,
    },
  });

  if (!document) {
    throw new VersionTagError("document not found", 404);
  }

  const existing = await prisma.versionTag.findFirst({
    where: {
      documentId,
      tagName,
    },
    select: { id: true },
  });

  if (existing) {
    throw new VersionTagError("tag already exists", 409);
  }

  const repo = new DocumentRepo(document.repoPath);
  await repo.checkout("main");
  const commitHash = await repo.headCommit();
  await repo.tag(tagName, input.releaseNotes?.trim() || `Release ${tagName}`);

  const tag = await prisma.versionTag.create({
    data: {
      documentId,
      tagName,
      commitHash,
      createdByUserId,
      releaseNotes: input.releaseNotes?.trim() || null,
    },
  });

  await recordAuditEvent({
    organizationId: document.organizationId,
    documentId,
    userId: createdByUserId,
    action: "version_tag.created",
    entityType: "version_tag",
    entityId: tag.id,
    metadata: {
      tagName,
      commitHash,
      releaseNotes: tag.releaseNotes,
    },
  });

  return tag;
}
