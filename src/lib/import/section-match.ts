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
  const matches: Array<ImportedSectionMatch | null> = Array(input.imported.length).fill(null);
  const consumedCurrentIndexes = new Set<number>();
  const consumedImportedIndexes = new Set<number>();

  input.imported.forEach((importedSection, importedIndex) => {
    const currentIndex = input.current.findIndex(
      (section, index) => !consumedCurrentIndexes.has(index) && section.id === importedSection.id,
    );

    if (currentIndex >= 0) {
      const currentSection = input.current[currentIndex];

      matches[importedIndex] = {
        currentSectionId: currentSection.id,
        importedSectionId: importedSection.id,
        reason: "id",
      };
      consumedCurrentIndexes.add(currentIndex);
      consumedImportedIndexes.add(importedIndex);
    }
  });

  input.imported.forEach((importedSection, importedIndex) => {
    if (consumedImportedIndexes.has(importedIndex)) {
      return;
    }

    const currentIndex = input.current.findIndex(
      (section, index) => (
        !consumedCurrentIndexes.has(index)
        && titlePathsEqual(section.titlePath, importedSection.titlePath)
      ),
    );

    if (currentIndex >= 0) {
      const currentSection = input.current[currentIndex];

      matches[importedIndex] = {
        currentSectionId: currentSection.id,
        importedSectionId: importedSection.id,
        reason: "title_path",
      };
      consumedCurrentIndexes.add(currentIndex);
      consumedImportedIndexes.add(importedIndex);
    }
  });

  return input.imported.map((importedSection, importedIndex) => (
    matches[importedIndex] ?? {
      currentSectionId: null,
      importedSectionId: importedSection.id,
      reason: "unmatched",
    }
  ));
}

function titlePathsEqual(left: string[], right: string[]) {
  return left.length === right.length && left.every((segment, index) => segment === right[index]);
}
