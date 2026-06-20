import { prisma } from "@/src/lib/prisma";
import { recordAuditEvent } from "@/src/lib/admin/audit-service";
import {
  AgentProviderConfigurationError,
  OpenAICompatibleAgentProvider,
  type AgentProvider,
} from "@/src/lib/agent/provider";

export const DEFAULT_AGENT_SYSTEM_PROMPT = [
  "You are an office document editor.",
  "Preserve Markdown structure, headings, citations, and numbering unless the user asks to change them.",
  "Prefer precise wording changes over broad rewrites.",
].join("\n");

export class AgentProviderNotConfiguredError extends Error {
  constructor(message = "No enabled agent provider is configured") {
    super(message);
    this.name = "AgentProviderNotConfiguredError";
  }
}

export interface AgentProviderInput {
  organizationId: string;
  name: string;
  type: string;
  baseUrl: string;
  model: string;
  secretRef: string;
  enabled: boolean;
  actorUserId?: string | null;
}

export interface AgentInput {
  organizationId: string;
  providerId: string;
  name: string;
  purpose: string;
  systemPrompt: string;
  enabled: boolean;
  actorUserId?: string | null;
}

export async function listAgentConfiguration(organizationId: string) {
  const [providers, agents] = await Promise.all([
    prisma.agentProvider.findMany({
      where: { organizationId },
      include: {
        agents: {
          select: {
            id: true,
            name: true,
            enabled: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.agent.findMany({
      where: { organizationId },
      include: {
        provider: {
          select: {
            id: true,
            name: true,
            enabled: true,
            model: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  return { providers, agents };
}

export async function createAgentProvider(input: AgentProviderInput) {
  const provider = await prisma.agentProvider.create({
    data: {
      organizationId: input.organizationId,
      type: normalizeProviderType(input.type),
      name: input.name.trim(),
      baseUrl: input.baseUrl.trim(),
      model: input.model.trim(),
      secretRef: input.secretRef.trim(),
      enabled: input.enabled,
      defaultParams: { temperature: 0.2 },
    },
  });

  await recordAuditEvent({
    organizationId: input.organizationId,
    userId: input.actorUserId ?? null,
    action: "agent_provider.created",
    entityType: "agent_provider",
    entityId: provider.id,
    metadata: {
      name: provider.name,
      type: provider.type,
      model: provider.model,
      enabled: provider.enabled,
    },
  });

  return provider;
}

export async function createAgent(input: AgentInput) {
  const agent = await prisma.agent.create({
    data: {
      organizationId: input.organizationId,
      providerId: input.providerId,
      name: input.name.trim(),
      purpose: input.purpose.trim(),
      systemPrompt: input.systemPrompt.trim() || DEFAULT_AGENT_SYSTEM_PROMPT,
      toolPermissions: {
        sectionPatch: true,
        materials: true,
      },
      enabled: input.enabled,
    },
  });

  await recordAuditEvent({
    organizationId: input.organizationId,
    userId: input.actorUserId ?? null,
    action: "agent.created",
    entityType: "agent",
    entityId: agent.id,
    metadata: {
      providerId: input.providerId,
      name: agent.name,
      purpose: agent.purpose,
      enabled: agent.enabled,
    },
  });

  return agent;
}

export async function loadDefaultSectionDiffProvider(
  organizationId: string,
): Promise<AgentProvider> {
  const agent = await prisma.agent.findFirst({
    where: {
      organizationId,
      enabled: true,
      provider: {
        enabled: true,
      },
    },
    include: {
      provider: true,
    },
    orderBy: { createdAt: "asc" },
  });

  if (!agent) {
    throw new AgentProviderNotConfiguredError();
  }

  if (agent.provider.type !== "openai_compatible") {
    throw new AgentProviderConfigurationError(
      `Unsupported provider type ${agent.provider.type}`,
    );
  }

  return new OpenAICompatibleAgentProvider({
    name: agent.provider.name,
    baseUrl: agent.provider.baseUrl,
    model: agent.provider.model,
    apiKey: process.env[agent.provider.secretRef],
    systemPrompt: agent.systemPrompt,
    defaultParams: agent.provider.defaultParams,
  });
}

function normalizeProviderType(type: string) {
  const normalized = type.trim() || "openai_compatible";
  if (normalized !== "openai_compatible") {
    throw new AgentProviderConfigurationError(
      `Unsupported provider type ${normalized}`,
    );
  }

  return normalized;
}
