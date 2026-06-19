import { describe, expect, it } from "vitest";
import { splitOfficeOutlineIntoSections } from "@/src/lib/import/docx-importer";

describe("splitOfficeOutlineIntoSections", () => {
  it("splits paragraphs under heading sections", () => {
    const sections = splitOfficeOutlineIntoSections([
      { type: "heading", level: 1, text: "Intro", sourceStyle: "Heading1" },
      { type: "paragraph", text: "Hello" },
      { type: "heading", level: 1, text: "Scope", sourceStyle: "Heading1" },
      { type: "paragraph", text: "World" },
    ]);

    expect(sections).toHaveLength(2);
    expect(sections[0].title).toBe("Intro");
    expect(sections[0].markdown).toContain("Hello");
    expect(sections[1].markdown).toContain("World");
  });

  it("keeps table and image nodes in the current section markdown", () => {
    const sections = splitOfficeOutlineIntoSections([
      { type: "heading", level: 2, text: "Evidence", sourceStyle: "Heading2" },
      { type: "table", html: "<table><tr><td>A</td></tr></table>" },
      { type: "image", path: "assets/chart.png", alt: "Trend chart" },
    ]);

    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatchObject({
      id: "sec_1",
      title: "Evidence",
      level: 2,
      sourceStyle: "Heading2",
    });
    expect(sections[0].markdown).toContain("<table><tr><td>A</td></tr></table>");
    expect(sections[0].markdown).toContain("![Trend chart](assets/chart.png)");
  });

  it("creates a fallback single section when content has no heading", () => {
    const sections = splitOfficeOutlineIntoSections([
      { type: "paragraph", text: "Loose opening paragraph" },
      { type: "image", path: "assets/intro.png" },
    ]);

    expect(sections).toHaveLength(1);
    expect(sections[0].title).toBe("Imported Document");
    expect(sections[0].markdown).toContain("# Imported Document");
    expect(sections[0].markdown).toContain("Loose opening paragraph");
    expect(sections[0].markdown).toContain("![](assets/intro.png)");
  });
});
