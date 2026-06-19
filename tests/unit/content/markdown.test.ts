import { describe, expect, it } from "vitest";
import {
  parseSectionMarkdown,
  serializeSectionMarkdown,
} from "@/src/lib/content/markdown";

describe("section markdown", () => {
  it("round trips frontmatter and body", () => {
    const parsed = parseSectionMarkdown(`---
sectionId: sec_1
title: Intro
level: 1
sourceStyle: Heading1
---

# Intro

Hello`);

    expect(parsed.frontmatter).toEqual({
      sectionId: "sec_1",
      title: "Intro",
      level: 1,
      sourceStyle: "Heading1",
    });
    expect(parsed.body).toContain("Hello");

    const reparsed = parseSectionMarkdown(serializeSectionMarkdown(parsed));

    expect(reparsed).toEqual(parsed);
  });

  it("omits optional sourceStyle when it is absent", () => {
    const serialized = serializeSectionMarkdown({
      frontmatter: {
        sectionId: "sec_1",
        title: "Intro",
        level: 1,
      },
      body: "# Intro\n",
    });

    expect(serialized).toContain("sectionId: sec_1");
    expect(serialized).not.toContain("sourceStyle");
    expect(parseSectionMarkdown(serialized).frontmatter.sourceStyle).toBeUndefined();
  });
});
