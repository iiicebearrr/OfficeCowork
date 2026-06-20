import { DocumentRepo } from "@/src/lib/git/document-repo";
import { prisma } from "@/src/lib/prisma";

export class VersionTagError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 = 400) {
    super(message);
    this.name = "VersionTagError";
  }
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

  return prisma.versionTag.create({
    data: {
      documentId,
      tagName,
      commitHash,
      createdByUserId,
      releaseNotes: input.releaseNotes?.trim() || null,
    },
  });
}
