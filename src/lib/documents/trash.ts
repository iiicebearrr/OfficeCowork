import { rm } from "node:fs/promises";

import { recordAuditEvent } from "@/src/lib/admin/audit-service";
import { prisma } from "@/src/lib/prisma";

const trashRetentionDays = 7;
const millisecondsPerDay = 24 * 60 * 60 * 1000;

export class DocumentTrashError extends Error {
  constructor(message: string, readonly status: 400 | 404 = 400) {
    super(message);
    this.name = "DocumentTrashError";
  }
}

export interface TrashDocumentInput {
  documentId: string;
  actorUserId?: string | null;
  now?: Date;
}

export interface PurgeExpiredTrashedDocumentsInput {
  now?: Date;
}

export async function trashDocument(input: TrashDocumentInput) {
  const documentId = input.documentId.trim();
  const actorUserId = input.actorUserId?.trim() || null;

  if (!documentId) {
    throw new DocumentTrashError("documentId is required");
  }

  const document = await prisma.document.findUnique({
    where: { id: documentId },
  });

  if (!document) {
    throw new DocumentTrashError("document not found", 404);
  }

  if (document.deletedAt && document.trashExpiresAt) {
    return document;
  }

  const deletedAt = input.now ?? new Date();
  const trashExpiresAt = new Date(deletedAt.getTime() + trashRetentionDays * millisecondsPerDay);
  const updatedDocument = await prisma.document.update({
    where: { id: document.id },
    data: {
      folderId: null,
      deletedAt,
      trashExpiresAt,
      deletedByUserId: actorUserId,
    },
  });

  await recordAuditEvent({
    organizationId: document.organizationId,
    documentId: document.id,
    userId: actorUserId,
    action: "document.trashed",
    entityType: "document",
    entityId: document.id,
    metadata: {
      title: document.title,
      deletedAt: deletedAt.toISOString(),
      trashExpiresAt: trashExpiresAt.toISOString(),
    },
  });

  return updatedDocument;
}

export async function purgeExpiredTrashedDocuments(input: PurgeExpiredTrashedDocumentsInput = {}) {
  const now = input.now ?? new Date();
  const expiredDocuments = await prisma.document.findMany({
    where: {
      deletedAt: { not: null },
      trashExpiresAt: { lte: now },
    },
    select: {
      id: true,
      repoPath: true,
    },
  });

  if (expiredDocuments.length === 0) {
    return { count: 0, documentIds: [] as string[] };
  }

  const documentIds = expiredDocuments.map((document) => document.id);
  const result = await prisma.document.deleteMany({
    where: {
      id: { in: documentIds },
      deletedAt: { not: null },
      trashExpiresAt: { lte: now },
    },
  });

  await Promise.all(expiredDocuments.map((document) => (
    rm(document.repoPath, { force: true, recursive: true })
  )));

  return {
    count: result.count,
    documentIds,
  };
}
