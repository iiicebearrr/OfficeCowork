import { describe, expect, it } from "vitest";
import { documentManifestSchema } from "@/src/lib/domain/schemas";

describe("documentManifestSchema", () => {
  it("accepts a valid section manifest", () => {
    const parsed = documentManifestSchema.parse({
      schemaVersion: 1,
      documentId: "doc_1",
      title: "Contract",
      sections: [{
        id: "sec_1",
        title: "Introduction",
        level: 1,
        filename: "0001-introduction.md",
        titlePath: ["Introduction"],
        sourceStyle: "Heading1",
      }],
      assets: [],
    });

    expect(parsed.sections[0].id).toBe("sec_1");
  });

  it("rejects invalid heading levels", () => {
    expect(() => documentManifestSchema.parse({
      schemaVersion: 1,
      documentId: "doc_1",
      title: "Contract",
      sections: [{
        id: "sec_1",
        title: "Introduction",
        level: 9,
        filename: "0001-introduction.md",
        titlePath: ["Introduction"],
      }],
      assets: [],
    })).toThrow();
  });
});
