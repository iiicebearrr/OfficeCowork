import { describe, expect, it } from "vitest";

import { MockAgentProvider } from "@/src/lib/agent/provider";

describe("MockAgentProvider", () => {
  it("appends the instruction as an agent note", async () => {
    const provider = new MockAgentProvider();

    const patch = await provider.createSectionPatch({
      instruction: "Add a concise summary",
      sectionMarkdown: "# Section\n\nExisting content",
      materials: [],
    });

    expect(patch).toEqual({
      type: "replace_section",
      replacementMarkdown:
        "# Section\n\nExisting content\n\n> Agent note: Add a concise summary\n",
    });
  });

  it("preserves the original section markdown when appending", async () => {
    const provider = new MockAgentProvider();
    const sectionMarkdown = "# Section\n\nExisting content\n\n ";

    const patch = await provider.createSectionPatch({
      instruction: "Add a concise summary",
      sectionMarkdown,
      materials: [],
    });

    expect(patch).toEqual({
      type: "replace_section",
      replacementMarkdown:
        `${sectionMarkdown}\n\n> Agent note: Add a concise summary\n`,
    });
  });
});
