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

    const byTitlePath = input.current.find(
      (section) => titlePathsEqual(section.titlePath, importedSection.titlePath),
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

function titlePathsEqual(left: string[], right: string[]) {
  return left.length === right.length && left.every((segment, index) => segment === right[index]);
}
