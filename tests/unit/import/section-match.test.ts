import { describe, expect, it } from "vitest";
import { matchImportedSections } from "@/src/lib/import/section-match";

describe("matchImportedSections", () => {
  it("matches sections by id first", () => {
    const result = matchImportedSections({
      current: [
        { id: "sec_1", title: "Intro", titlePath: ["Intro"], index: 0 },
        { id: "sec_2", title: "Renamed Intro", titlePath: ["Renamed Intro"], index: 1 },
      ],
      imported: [{ id: "sec_1", title: "Renamed Intro", titlePath: ["Renamed Intro"], index: 0 }],
    });

    expect(result[0]).toMatchObject({
      currentSectionId: "sec_1",
      importedSectionId: "sec_1",
      reason: "id",
    });
  });

  it("matches sections by title path when ids differ", () => {
    const result = matchImportedSections({
      current: [{ id: "sec_1", title: "Details", titlePath: ["Intro", "Details"], index: 0 }],
      imported: [{ id: "imported_1", title: "Details", titlePath: ["Intro", "Details"], index: 0 }],
    });

    expect(result[0]).toMatchObject({
      currentSectionId: "sec_1",
      importedSectionId: "imported_1",
      reason: "title_path",
    });
  });

  it("does not reuse a current section consumed by an id match for title path matching", () => {
    const result = matchImportedSections({
      current: [{ id: "sec_1", title: "Intro", titlePath: ["Intro"], index: 0 }],
      imported: [
        { id: "sec_1", title: "Intro", titlePath: ["Intro"], index: 0 },
        { id: "imported_2", title: "Intro", titlePath: ["Intro"], index: 1 },
      ],
    });

    expect(result).toEqual([
      {
        currentSectionId: "sec_1",
        importedSectionId: "sec_1",
        reason: "id",
      },
      {
        currentSectionId: null,
        importedSectionId: "imported_2",
        reason: "unmatched",
      },
    ]);
  });

  it("does not match title paths that only differ by case", () => {
    const result = matchImportedSections({
      current: [{ id: "sec_1", title: "Details", titlePath: ["Intro", "Details"], index: 0 }],
      imported: [{ id: "imported_1", title: "details", titlePath: ["Intro", "details"], index: 0 }],
    });

    expect(result[0]).toMatchObject({
      currentSectionId: null,
      importedSectionId: "imported_1",
      reason: "unmatched",
    });
  });

  it("does not match title paths with different array boundaries", () => {
    const result = matchImportedSections({
      current: [{ id: "sec_1", title: "Details", titlePath: ["Intro / Details"], index: 0 }],
      imported: [{ id: "imported_1", title: "Details", titlePath: ["Intro", "Details"], index: 0 }],
    });

    expect(result[0]).toMatchObject({
      currentSectionId: null,
      importedSectionId: "imported_1",
      reason: "unmatched",
    });
  });

  it("marks imported sections without id or title path matches as unmatched", () => {
    const result = matchImportedSections({
      current: [{ id: "sec_1", title: "Intro", titlePath: ["Intro"], index: 0 }],
      imported: [{ id: "imported_1", title: "Summary", titlePath: ["Summary"], index: 0 }],
    });

    expect(result[0]).toMatchObject({
      currentSectionId: null,
      importedSectionId: "imported_1",
      reason: "unmatched",
    });
  });
});
