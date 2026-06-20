import { beforeEach, describe, expect, it, vi } from "vitest";

const fakeDb = vi.hoisted(() => {
  const prisma = {
    agentProvider: {
      create: vi.fn(async ({ data }) => ({
        id: "provider_1",
        ...data,
      })),
    },
    agent: {
      create: vi.fn(async ({ data }) => ({
        id: "agent_1",
        ...data,
      })),
    },
    auditEvent: {
      create: vi.fn(async ({ data }) => ({
        id: `audit_${data.entityId}`,
        ...data,
        createdAt: new Date("2026-06-20T00:00:00.000Z"),
      })),
    },
  };

  return {
    prisma,
    reset() {
      prisma.agentProvider.create.mockClear();
      prisma.agent.create.mockClear();
      prisma.auditEvent.create.mockClear();
    },
  };
});

vi.mock("@/src/lib/prisma", () => ({
  prisma: fakeDb.prisma,
}));

import {
  createAgent,
  createAgentProvider,
} from "@/src/lib/agent/config-service";

beforeEach(() => {
  fakeDb.reset();
});

describe("agent configuration service", () => {
  it("records an audit event when creating a provider", async () => {
    await expect(createAgentProvider({
      organizationId: "org_1",
      name: "Primary",
      type: "openai_compatible",
      baseUrl: "https://api.example.test/v1",
      model: "office-model",
      secretRef: "OPENAI_API_KEY",
      enabled: true,
      actorUserId: "admin_1",
    })).resolves.toMatchObject({
      id: "provider_1",
      name: "Primary",
    });

    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "org_1",
        userId: "admin_1",
        action: "agent_provider.created",
        entityType: "agent_provider",
        entityId: "provider_1",
      }),
    });
  });

  it("records an audit event when creating an agent", async () => {
    await expect(createAgent({
      organizationId: "org_1",
      providerId: "provider_1",
      name: "Editor",
      purpose: "Section edits",
      systemPrompt: "Edit docs",
      enabled: true,
      actorUserId: "admin_1",
    })).resolves.toMatchObject({
      id: "agent_1",
      name: "Editor",
    });

    expect(fakeDb.prisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "org_1",
        userId: "admin_1",
        action: "agent.created",
        entityType: "agent",
        entityId: "agent_1",
      }),
    });
  });
});
