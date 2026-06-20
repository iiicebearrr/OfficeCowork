import { describe, expect, it, vi } from "vitest";

import {
  AgentProviderConfigurationError,
  OpenAICompatibleAgentProvider,
} from "@/src/lib/agent/provider";

describe("OpenAICompatibleAgentProvider", () => {
  it("requests a section patch from an OpenAI-compatible chat completion API", async () => {
    const fetcher = vi.fn(async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      void input;
      void init;

      return new Response(JSON.stringify({
        choices: [{
          message: {
            content: JSON.stringify({
              type: "replace_section",
              replacementMarkdown: "# Section\n\nUpdated content\n",
            }),
          },
        }],
      }), { status: 200 });
    });

    const provider = new OpenAICompatibleAgentProvider({
      apiKey: "sk-test",
      baseUrl: "https://llm.example.test/v1",
      model: "office-editor",
      name: "Primary LLM",
      systemPrompt: "Edit only the selected Markdown section.",
      defaultParams: {
        temperature: 0.1,
      },
    }, fetcher as typeof fetch);

    const patch = await provider.createSectionPatch({
      instruction: "Tighten the wording",
      sectionMarkdown: "# Section\n\nExisting content",
      selectedText: "Existing content",
      materials: [{ filename: "brief.md", text: "Use formal tone." }],
    });

    expect(patch).toEqual({
      type: "replace_section",
      replacementMarkdown: "# Section\n\nUpdated content\n",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://llm.example.test/v1/chat/completions",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer sk-test",
          "Content-Type": "application/json",
        }),
      }),
    );

    const calls = fetcher.mock.calls as Array<[string | URL | Request, RequestInit?]>;
    const requestInit = calls[0]?.[1];
    const body = JSON.parse(String(requestInit?.body)) as {
      model: string;
      messages: Array<{ role: string; content: string }>;
      temperature: number;
      response_format: { type: string };
    };

    expect(body.model).toBe("office-editor");
    expect(body.temperature).toBe(0.1);
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.messages[0]).toMatchObject({
      role: "system",
      content: expect.stringContaining("replace_section"),
    });
    expect(body.messages[1]?.content).toContain("Tighten the wording");
    expect(body.messages[1]?.content).toContain("Use formal tone.");
  });

  it("rejects providers without an API key", async () => {
    const provider = new OpenAICompatibleAgentProvider({
      apiKey: "",
      baseUrl: "https://llm.example.test/v1",
      model: "office-editor",
      name: "Primary LLM",
      systemPrompt: "Edit only the selected Markdown section.",
    });

    await expect(provider.createSectionPatch({
      instruction: "Tighten the wording",
      sectionMarkdown: "# Section\n\nExisting content",
      materials: [],
    })).rejects.toBeInstanceOf(AgentProviderConfigurationError);
  });
});
