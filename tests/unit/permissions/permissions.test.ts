import { describe, expect, it } from "vitest";
import { canPerformAction } from "@/src/lib/permissions/permissions";

describe("canPerformAction", () => {
  it("allows a direct section grant", () => {
    expect(canPerformAction({
      userId: "u1",
      teamIds: [],
      action: "edit",
      target: { documentId: "doc_1", sectionId: "sec_1" },
      grants: [{
        principalType: "user",
        principalId: "u1",
        action: "edit",
        scope: "section",
        scopeId: "sec_1",
      }],
    })).toBe(true);
  });

  it("denies section access without view grant", () => {
    expect(canPerformAction({
      userId: "u1",
      teamIds: [],
      action: "view",
      target: { documentId: "doc_1", sectionId: "sec_2" },
      grants: [{
        principalType: "user",
        principalId: "u1",
        action: "view",
        scope: "section",
        scopeId: "sec_1",
      }],
    })).toBe(false);
  });
});
