import type { SectionPatch } from "@/src/lib/agent/patch";
import { validateAgentPatch } from "@/src/lib/agent/section-diff";

export interface AgentProviderRequest {
  instruction: string;
  selectedText?: string;
  sectionMarkdown: string;
  materials: Array<{ filename: string; text: string }>;
}

export interface AgentProvider {
  createSectionPatch(request: AgentProviderRequest): Promise<SectionPatch>;
}

export class AgentProviderConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgentProviderConfigurationError";
  }
}

export class AgentProviderResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgentProviderResponseError";
  }
}

interface OpenAICompatibleAgentProviderConfig {
  apiKey: string | undefined;
  baseUrl: string;
  model: string;
  name: string;
  systemPrompt: string;
  defaultParams?: unknown;
}

type Fetcher = typeof fetch;

export class OpenAICompatibleAgentProvider implements AgentProvider {
  constructor(
    private readonly config: OpenAICompatibleAgentProviderConfig,
    private readonly fetcher: Fetcher = fetch,
  ) {}

  async createSectionPatch(request: AgentProviderRequest): Promise<SectionPatch> {
    const apiKey = this.config.apiKey?.trim();
    if (!apiKey) {
      throw new AgentProviderConfigurationError(
        `Missing API key for agent provider ${this.config.name}`,
      );
    }

    const response = await this.fetcher(chatCompletionsUrl(this.config.baseUrl), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          {
            role: "system",
            content: systemPrompt(this.config.systemPrompt),
          },
          {
            role: "user",
            content: userPrompt(request),
          },
        ],
        response_format: { type: "json_object" },
        ...normalizedDefaultParams(this.config.defaultParams),
      }),
    });

    if (!response.ok) {
      throw new AgentProviderResponseError(
        `Agent provider ${this.config.name} returned HTTP ${response.status}`,
      );
    }

    const payload = await response.json() as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== "string" || content.trim().length === 0) {
      throw new AgentProviderResponseError(
        `Agent provider ${this.config.name} returned an empty response`,
      );
    }

    return validateAgentPatch(parseProviderJson(content));
  }
}

function chatCompletionsUrl(baseUrl: string) {
  const normalizedBaseUrl = baseUrl.trim().endsWith("/")
    ? baseUrl.trim()
    : `${baseUrl.trim()}/`;

  return new URL("chat/completions", normalizedBaseUrl).toString();
}

function systemPrompt(configuredPrompt: string) {
  return [
    configuredPrompt.trim(),
    "",
    "You are editing one Markdown section from a version-controlled office document.",
    "Return only strict JSON with this shape:",
    "{\"type\":\"replace_section\",\"replacementMarkdown\":\"<complete replacement markdown>\"}",
    "The replacementMarkdown must be the complete edited section, not a diff.",
    "Do not edit outside the provided section.",
  ].join("\n");
}

function userPrompt(request: AgentProviderRequest) {
  const parts = [
    `Instruction:\n${request.instruction.trim()}`,
    request.selectedText ? `Selected text:\n${request.selectedText}` : null,
    `Current section Markdown:\n${request.sectionMarkdown}`,
  ];

  if (request.materials.length > 0) {
    parts.push([
      "Reference materials:",
      ...request.materials.map((material) => (
        `--- ${material.filename} ---\n${material.text}`
      )),
    ].join("\n"));
  }

  return parts.filter(Boolean).join("\n\n");
}

function normalizedDefaultParams(defaultParams: unknown) {
  if (!defaultParams || typeof defaultParams !== "object" || Array.isArray(defaultParams)) {
    return { temperature: 0.2 };
  }

  const source = defaultParams as Record<string, unknown>;
  const result: Record<string, number> = {};

  for (const key of [
    "temperature",
    "top_p",
    "max_tokens",
    "presence_penalty",
    "frequency_penalty",
  ]) {
    const value = source[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      result[key] = value;
    }
  }

  return Object.keys(result).length > 0 ? result : { temperature: 0.2 };
}

function parseProviderJson(content: string) {
  try {
    return JSON.parse(content) as unknown;
  } catch (error) {
    throw new AgentProviderResponseError(
      error instanceof Error ? error.message : "Agent provider returned invalid JSON",
    );
  }
}
