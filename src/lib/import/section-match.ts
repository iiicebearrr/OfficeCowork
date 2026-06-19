export interface ComparableSection {
  id: string;
  title: string;
  titlePath: string[];
  index: number;
}

export type ImportedSectionMatchReason = "id" | "title_path" | "unmatched";

export interface ImportedSectionMatch {
  currentSectionId: string | null;
  importedSectionId: string;
  reason: ImportedSectionMatchReason;
}

export function matchImportedSections(input: {
  current: ComparableSection[];
  imported: ComparableSection[];
}): ImportedSectionMatch[] {
  return input.imported.map((importedSection) => {
    const byId = input.current.find((section) => section.id === importedSection.id);

    if (byId) {
      return {
        currentSectionId: byId.id,
        importedSectionId: importedSection.id,
        reason: "id",
      };
    }

    const importedTitlePath = normalizeTitlePath(importedSection.titlePath);
    const byTitlePath = input.current.find(
      (section) => normalizeTitlePath(section.titlePath) === importedTitlePath,
    );

    if (byTitlePath) {
      return {
        currentSectionId: byTitlePath.id,
        importedSectionId: importedSection.id,
        reason: "title_path",
      };
    }

    return {
      currentSectionId: null,
      importedSectionId: importedSection.id,
      reason: "unmatched",
    };
  });
}

function normalizeTitlePath(titlePath: string[]) {
  return titlePath.join(" / ").toLowerCase();
}
