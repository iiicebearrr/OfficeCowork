import { describe, expect, it } from "vitest";
import { classifyImportMerge } from "@/src/lib/import/import-merge";

describe("classifyImportMerge", () => {
  it("classifies added sections", () => {
    expect(classifyImportMerge({ importedMarkdown: "# New" })).toBe("added");
  });

  it("classifies deleted sections", () => {
    expect(classifyImportMerge({ currentMarkdown: "# Old" })).toBe("deleted");
  });

  it("classifies unchanged sections", () => {
    expect(classifyImportMerge({ currentMarkdown: "# Same", importedMarkdown: "# Same" })).toBe("unchanged");
  });

  it("classifies modified sections", () => {
    expect(classifyImportMerge({ currentMarkdown: "# Old", importedMarkdown: "# New" })).toBe("modified");
  });
});
