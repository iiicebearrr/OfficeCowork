import { beforeEach, describe, expect, it, vi } from "vitest";

const fakeDb = vi.hoisted(() => {
  const events: Array<{
    id: string;
    organizationId: string | null;
    documentId: string | null;
    userId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata: unknown;
    createdAt: Date;
    organization?: { name: string } | null;
    document?: { title: string } | null;
    user?: { name: string; email: string } | null;
  }> = [];

  const prisma = {
    auditEvent: {
      create: vi.fn(async ({ data }) => {
        const event = {
          id: `audit_${events.length + 1}`,
          organizationId: data.organizationId ?? null,
          documentId: data.documentId ?? null,
          userId: data.userId ?? null,
          action: data.action,
          entityType: data.entityType,
          entityId: data.entityId,
          metadata: data.metadata ?? {},
          createdAt: new Date("2026-06-20T00:00:00.000Z"),
        };
        events.push(event);
        return event;
      }),
      findMany: vi.fn(async ({ take }) => events
        .slice()
        .reverse()
        .slice(0, take)
        .map((event) => ({
          ...event,
          organization: event.organization ?? null,
          document: event.document ?? null,
          user: event.user ?? null,
        }))),
    },
  };

  return {
    events,
    prisma,
    reset() {
      events.length = 0;
      prisma.auditEvent.create.mockClear();
      prisma.auditEvent.findMany.mockClear();
    },
  };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

import {
  listAuditEvents,
  recordAuditEvent,
} from "@/src/lib/admin/audit-service";

beforeEach(() => {
  fakeDb.reset();
});

describe("audit service", () => {
  it("records an audit event with normalized optional relations and metadata", async () => {
    await expect(recordAuditEvent({
      organizationId: "org_1",
      documentId: "doc_1",
      userId: "user_1",
      action: "document.created",
      entityType: "document",
      entityId: "doc_1",
      metadata: { title: "Contract" },
    })).resolves.toMatchObject({
      id: "audit_1",
      action: "document.created",
      entityType: "document",
      entityId: "doc_1",
    });

    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: {
        organizationId: "org_1",
        documentId: "doc_1",
        userId: "user_1",
        action: "document.created",
        entityType: "document",
        entityId: "doc_1",
        metadata: { title: "Contract" },
      },
    });
  });

  it("lists recent audit events with display names for the admin page", async () => {
    fakeDb.events.push({
      id: "audit_1",
      organizationId: "org_1",
      documentId: "doc_1",
      userId: "user_1",
      action: "document.created",
      entityType: "document",
      entityId: "doc_1",
      metadata: { title: "Contract" },
      createdAt: new Date("2026-06-20T00:00:00.000Z"),
      organization: { name: "Acme" },
      document: { title: "Contract" },
      user: { name: "Ada", email: "ada@example.test" },
    });

    await expect(listAuditEvents({ limit: 20 })).resolves.toEqual([{
      id: "audit_1",
      organizationName: "Acme",
      documentTitle: "Contract",
      userName: "Ada",
      userEmail: "ada@example.test",
      action: "document.created",
      entityType: "document",
      entityId: "doc_1",
      metadata: { title: "Contract" },
      createdAt: "2026-06-20T00:00:00.000Z",
    }]);
  });
});
