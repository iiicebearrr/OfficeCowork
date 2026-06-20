import { describe, expect, it } from "vitest";

import {
  createSectionDiffPostHandler,
  POST,
} from "@/app/api/agent/section-diff/route";
import {
  MAX_AGENT_INSTRUCTION_LENGTH,
  MAX_AGENT_MATERIALS,
  MAX_AGENT_MATERIAL_TEXT_LENGTH,
  MAX_AGENT_SECTION_MARKDOWN_LENGTH,
  MAX_AGENT_SELECTED_TEXT_LENGTH,
} from "@/src/lib/agent/request";

function sectionDiffRequest(body: unknown) {
  return new Request("http://localhost/api/agent/section-diff", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("POST /api/agent/section-diff", () => {
  it.each([
    [{ sectionMarkdown: "# Section" }],
    [{ instruction: "Add a note" }],
    [{ documentId: "doc_1", instruction: "Add a note", sectionMarkdown: "# Section" }],
    [{ sectionId: "sec_1", instruction: "Add a note", sectionMarkdown: "# Section" }],
    [{ instruction: "", sectionMarkdown: "# Section" }],
    [{ instruction: "   ", sectionMarkdown: "# Section" }],
    [{ instruction: "Add a note", sectionMarkdown: "" }],
    [{ instruction: "Add a note", sectionMarkdown: "   " }],
    [{ instruction: 123, sectionMarkdown: "# Section" }],
    [{ instruction: "Add a note", sectionMarkdown: { text: "# Section" } }],
  ])("returns 400 for invalid section diff body %#", async (body) => {
    const response = await POST(sectionDiffRequest(body));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "invalid_agent_section_diff_request",
      message: expect.any(String),
    });
  });

  it.each([
    [{
      documentId: "doc_1",
      sectionId: "sec_1",
      instruction: "x".repeat(MAX_AGENT_INSTRUCTION_LENGTH + 1),
      sectionMarkdown: "# Section",
    }],
    [{
      documentId: "doc_1",
      sectionId: "sec_1",
      instruction: "Add a note",
      sectionMarkdown: "x".repeat(MAX_AGENT_SECTION_MARKDOWN_LENGTH + 1),
    }],
    [{
      documentId: "doc_1",
      sectionId: "sec_1",
      instruction: "Add a note",
      selectedText: "x".repeat(MAX_AGENT_SELECTED_TEXT_LENGTH + 1),
      sectionMarkdown: "# Section",
    }],
    [{
      documentId: "doc_1",
      sectionId: "sec_1",
      instruction: "Add a note",
      sectionMarkdown: "# Section",
      materials: Array.from({ length: MAX_AGENT_MATERIALS + 1 }, (_, index) => ({
        filename: `material-${index}.md`,
        text: "content",
      })),
    }],
    [{
      documentId: "doc_1",
      sectionId: "sec_1",
      instruction: "Add a note",
      sectionMarkdown: "# Section",
      materials: [{ filename: "source.md", text: "x".repeat(MAX_AGENT_MATERIAL_TEXT_LENGTH + 1) }],
    }],
  ])("returns 413 for oversized section diff body %#", async (body) => {
    const response = await POST(sectionDiffRequest(body));

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      error: "agent_section_diff_request_too_large",
      message: expect.any(String),
    });
  });

  it.each([
    [{ documentId: "doc_1", sectionId: "sec_1", instruction: "Add", sectionMarkdown: "# Section", materials: "not-array" }],
    [{ documentId: "doc_1", sectionId: "sec_1", instruction: "Add", sectionMarkdown: "# Section", materials: [{ filename: "a.md" }] }],
    [{ documentId: "doc_1", sectionId: "sec_1", instruction: "Add", sectionMarkdown: "# Section", materials: [{ filename: "", text: "content" }] }],
    [{ documentId: "doc_1", sectionId: "sec_1", instruction: "Add", sectionMarkdown: "# Section", materials: [{ filename: "a.md", text: 123 }] }],
  ])("returns 400 for invalid materials %#", async (body) => {
    const response = await POST(sectionDiffRequest(body));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "invalid_agent_section_diff_request",
      message: expect.any(String),
    });
  });

  it("returns 403 when the permission check denies the section edit", async () => {
    const handler = createSectionDiffPostHandler({
      getUserId: async () => "u1",
      canEditSection: () => false,
    });

    const response = await handler(sectionDiffRequest({
      documentId: "doc_1",
      sectionId: "sec_1",
      instruction: "Add a note",
      sectionMarkdown: "# Section",
    }));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "agent_section_diff_forbidden",
      message: expect.any(String),
    });
  });

  it("returns a patch and diff for valid input", async () => {
    const handler = createSectionDiffPostHandler({
      getUserId: async () => "u1",
      canEditSection: () => true,
      provider: {
        async createSectionPatch(request) {
          return {
            type: "replace_section",
            replacementMarkdown:
              `${request.sectionMarkdown}\n\n> Agent note: ${request.instruction}\n`,
          };
        },
      },
    });

    const response = await handler(sectionDiffRequest({
      documentId: "doc_1",
      sectionId: "sec_1",
      instruction: "Add a note",
      sectionMarkdown: "# Section\n\nExisting content",
    }));

    expect(response.status).toBe(200);
    const body = await response.json() as unknown;

    expect(body).toMatchObject({
      patch: {
        type: "replace_section",
        replacementMarkdown:
          "# Section\n\nExisting content\n\n> Agent note: Add a note\n",
      },
    });
    expect(body).toHaveProperty("diff");
    expect(Array.isArray((body as { diff?: unknown }).diff)).toBe(true);
    expect((body as { diff: Array<{ text: string }> }).diff.some((part) => (
      part.text.includes("> Agent note: Add a note")
    ))).toBe(true);
  });

  it("returns 503 when no real provider is configured", async () => {
    const handler = createSectionDiffPostHandler({
      getUserId: async () => "u1",
      canEditSection: () => true,
      loadProvider: async () => null,
    });

    const response = await handler(sectionDiffRequest({
      documentId: "doc_1",
      sectionId: "sec_1",
      instruction: "Add a note",
      sectionMarkdown: "# Section",
    }));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "agent_provider_not_configured",
      message: expect.any(String),
    });
  });

  it("returns a structured provider failure response", async () => {
    const handler = createSectionDiffPostHandler({
      getUserId: async () => "u1",
      canEditSection: () => true,
      provider: {
        async createSectionPatch() {
          throw new Error("provider unavailable");
        },
      },
    });

    const response = await handler(sectionDiffRequest({
      documentId: "doc_1",
      sectionId: "sec_1",
      instruction: "Add a note",
      sectionMarkdown: "# Section",
    }));

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: "agent_provider_failed",
      message: expect.any(String),
    });
  });

  it("returns a configuration response when a configured provider is missing credentials", async () => {
    const handler = createSectionDiffPostHandler({
      getUserId: async () => "u1",
      canEditSection: () => true,
      provider: {
        async createSectionPatch() {
          const { AgentProviderConfigurationError } = await import("@/src/lib/agent/provider");
          throw new AgentProviderConfigurationError("Missing API key");
        },
      },
    });

    const response = await handler(sectionDiffRequest({
      documentId: "doc_1",
      sectionId: "sec_1",
      instruction: "Add a note",
      sectionMarkdown: "# Section",
    }));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "agent_provider_not_configured",
      message: "Missing API key",
    });
  });

  it("returns a structured invalid provider output response", async () => {
    const handler = createSectionDiffPostHandler({
      getUserId: async () => "u1",
      canEditSection: () => true,
      provider: {
        async createSectionPatch() {
          return { type: "unknown" } as never;
        },
      },
    });

    const response = await handler(sectionDiffRequest({
      documentId: "doc_1",
      sectionId: "sec_1",
      instruction: "Add a note",
      sectionMarkdown: "# Section",
    }));

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: "agent_provider_invalid_patch",
      message: expect.any(String),
    });
  });
});
