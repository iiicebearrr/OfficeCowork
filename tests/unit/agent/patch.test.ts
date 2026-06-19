import { describe, expect, it } from "vitest";

import { applySectionPatch } from "@/src/lib/agent/patch";

describe("applySectionPatch", () => {
  it("applies a full replacement patch", () => {
    const result = applySectionPatch({
      originalMarkdown: "# Intro\n\nOld text",
      patch: {
        type: "replace_section",
        replacementMarkdown: "# Intro\n\nNew text",
      },
    });

    expect(result).toContain("New text");
  });
});
