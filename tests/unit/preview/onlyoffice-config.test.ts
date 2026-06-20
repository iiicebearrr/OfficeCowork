import { describe, expect, it } from "vitest";
import { createOnlyOfficeViewConfig } from "@/src/lib/preview/onlyoffice-config";

describe("createOnlyOfficeViewConfig", () => {
  it("uses view mode and revision-specific key", () => {
    const config = createOnlyOfficeViewConfig({
      documentId: "doc_1",
      branchId: "branch_1",
      revision: "rev_1",
      title: "Policy.docx",
      url: "http://localhost:3000/snapshots/preview.docx",
    });

    expect(config.editorConfig.mode).toBe("view");
    expect(config.document.key).toContain("doc_1-branch_1-rev_1");
    expect(config.document.fileType).toBe("docx");
    expect(config.document.permissions.edit).toBe(false);
  });

  it("limits document keys to 128 characters", () => {
    const config = createOnlyOfficeViewConfig({
      documentId: "doc_" + "a".repeat(80),
      branchId: "branch_" + "b".repeat(80),
      revision: "rev_" + "c".repeat(80),
      title: "Long.docx",
      url: "http://localhost:3000/snapshots/preview.docx",
    });

    expect(config.document.key).toHaveLength(128);
  });

  it("does not collide when long identifiers differ after the 128 character prefix", () => {
    const commonPrefix = {
      documentId: "doc_" + "a".repeat(80),
      branchId: "branch_" + "b".repeat(80),
      title: "Long.docx",
      url: "http://localhost:3000/snapshots/preview.docx",
    };

    const first = createOnlyOfficeViewConfig({
      ...commonPrefix,
      revision: "rev_" + "c".repeat(80) + "_one",
    });
    const second = createOnlyOfficeViewConfig({
      ...commonPrefix,
      revision: "rev_" + "c".repeat(80) + "_two",
    });

    expect(first.document.key).not.toBe(second.document.key);
    expect(first.document.key.length).toBeLessThanOrEqual(128);
    expect(second.document.key.length).toBeLessThanOrEqual(128);
  });
});
