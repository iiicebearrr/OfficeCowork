import type { SectionCompareStatus } from "@/src/lib/domain/types";

export function classifyImportMerge(input: {
  currentMarkdown?: string;
  importedMarkdown?: string;
}): SectionCompareStatus {
  if (input.currentMarkdown === undefined && input.importedMarkdown !== undefined) {
    return "added";
  }

  if (input.currentMarkdown !== undefined && input.importedMarkdown === undefined) {
    return "deleted";
  }

  if (input.currentMarkdown === input.importedMarkdown) {
    return "unchanged";
  }

  return "modified";
}
