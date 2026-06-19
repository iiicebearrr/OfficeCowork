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
        scopeId: "doc_1:sec_1",
      }],
    })).toBe(true);
  });

  it("denies an unqualified section grant with the same section id in another document", () => {
    expect(canPerformAction({
      userId: "u1",
      teamIds: [],
      action: "edit",
      target: { documentId: "doc_2", sectionId: "sec_1" },
      grants: [{
        principalType: "user",
        principalId: "u1",
        action: "edit",
        scope: "section",
        scopeId: "sec_1",
      }],
    })).toBe(false);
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
        scopeId: "doc_1:sec_1",
      }],
    })).toBe(false);
  });

  it("allows a team grant", () => {
    expect(canPerformAction({
      userId: "u1",
      teamIds: ["team_1"],
      action: "comment",
      target: { documentId: "doc_1" },
      grants: [{
        principalType: "team",
        principalId: "team_1",
        action: "comment",
        scope: "document",
        scopeId: "doc_1",
      }],
    })).toBe(true);
  });

  it("allows a document grant", () => {
    expect(canPerformAction({
      userId: "u1",
      teamIds: [],
      action: "view",
      target: { documentId: "doc_1", sectionId: "sec_1" },
      grants: [{
        principalType: "user",
        principalId: "u1",
        action: "view",
        scope: "document",
        scopeId: "doc_1",
      }],
    })).toBe(true);
  });

  it("allows a branch grant", () => {
    expect(canPerformAction({
      userId: "u1",
      teamIds: [],
      action: "review",
      target: { documentId: "doc_1", branchId: "branch_1" },
      grants: [{
        principalType: "user",
        principalId: "u1",
        action: "review",
        scope: "branch",
        scopeId: "branch_1",
      }],
    })).toBe(true);
  });

  it("allows admin grants to perform another action", () => {
    expect(canPerformAction({
      userId: "u1",
      teamIds: [],
      action: "merge",
      target: { documentId: "doc_1", sectionId: "sec_1" },
      grants: [{
        principalType: "user",
        principalId: "u1",
        action: "admin",
        scope: "section",
        scopeId: "doc_1:sec_1",
      }],
    })).toBe(true);
  });
});
