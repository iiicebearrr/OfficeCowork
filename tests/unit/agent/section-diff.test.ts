import { describe, expect, it } from "vitest";

import {
  createMarkdownDiff,
  validateAgentPatch,
} from "@/src/lib/agent/section-diff";

describe("section diff", () => {
  it("creates semantic diff operations", () => {
    const diff = createMarkdownDiff("# Intro\n\nOld", "# Intro\n\nNew");

    expect(diff.length).toBeGreaterThan(0);
    expect(
      diff.some((part) => part.text.includes("Old") || part.text.includes("New")),
    ).toBe(true);
  });

  it("validates replacement patches", () => {
    const patch = validateAgentPatch({
      type: "replace_section",
      replacementMarkdown: "# Intro\n\nUpdated",
    });

    expect(patch.replacementMarkdown).toContain("Updated");
  });
});
