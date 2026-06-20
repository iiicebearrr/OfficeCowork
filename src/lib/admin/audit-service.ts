import { Prisma } from "@prisma/client";

import { prisma } from "@/src/lib/prisma";

export interface RecordAuditEventInput {
  organizationId?: string | null;
  documentId?: string | null;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
}

export interface AuditEventListItem {
  id: string;
  organizationName: string | null;
  documentTitle: string | null;
  userName: string | null;
  userEmail: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: unknown;
  createdAt: string;
}

export async function recordAuditEvent(input: RecordAuditEventInput) {
  return prisma.auditEvent.create({
    data: {
      organizationId: normalizeOptionalId(input.organizationId),
      documentId: normalizeOptionalId(input.documentId),
      userId: normalizeOptionalId(input.userId),
      action: input.action.trim(),
      entityType: input.entityType.trim(),
      entityId: input.entityId.trim(),
      metadata: input.metadata ?? {},
    },
  });
}

export async function listAuditEvents(input: {
  organizationId?: string;
  documentId?: string;
  limit?: number;
} = {}): Promise<AuditEventListItem[]> {
  const limit = Math.min(Math.max(input.limit ?? 100, 1), 200);
  const events = await prisma.auditEvent.findMany({
    where: {
      ...(input.organizationId ? { organizationId: input.organizationId } : {}),
      ...(input.documentId ? { documentId: input.documentId } : {}),
    },
    include: {
      organization: { select: { name: true } },
      document: { select: { title: true } },
      user: { select: { name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return events.map((event) => ({
    id: event.id,
    organizationName: event.organization?.name ?? null,
    documentTitle: event.document?.title ?? null,
    userName: event.user?.name ?? null,
    userEmail: event.user?.email ?? null,
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId,
    metadata: event.metadata,
    createdAt: event.createdAt.toISOString(),
  }));
}

function normalizeOptionalId(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}
