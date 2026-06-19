import { describe, expect, it } from "vitest";

import { POST } from "@/app/api/agent/section-diff/route";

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
      error: "instruction and sectionMarkdown are required",
    });
  });

  it("returns a patch and diff for valid input", async () => {
    const response = await POST(sectionDiffRequest({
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
});
