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
    expect(config.document.key).toBe("doc_1-branch_1-rev_1");
    expect(config.document.fileType).toBe("docx");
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
});
