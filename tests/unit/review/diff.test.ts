import { describe, expect, it } from "vitest";
import { classifySectionChanges } from "@/src/lib/review/diff";

describe("classifySectionChanges", () => {
  it("classifies added, deleted, and modified sections", () => {
    const changes = classifySectionChanges({
      base: [
        { sectionId: "a", markdown: "one" },
        { sectionId: "b", markdown: "two" },
      ],
      head: [
        { sectionId: "a", markdown: "one changed" },
        { sectionId: "c", markdown: "three" },
      ],
    });

    expect(changes).toEqual([
      { sectionId: "a", status: "modified" },
      { sectionId: "b", status: "deleted" },
      { sectionId: "c", status: "added" },
    ]);
  });
});
