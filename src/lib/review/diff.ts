export type SectionChange =
  | { sectionId: string; status: "added" }
  | { sectionId: string; status: "deleted" }
  | { sectionId: string; status: "modified" };

type InternalSectionChange = SectionChange | { sectionId: string; status: "unchanged" };

export function classifySectionChanges(input: {
  base: Array<{ sectionId: string; markdown: string }>;
  head: Array<{ sectionId: string; markdown: string }>;
}): SectionChange[] {
  const baseById = new Map(input.base.map((section) => [section.sectionId, section]));
  const headById = new Map(input.head.map((section) => [section.sectionId, section]));
  const ids = [...new Set([...baseById.keys(), ...headById.keys()])].sort();

  return ids
    .map((sectionId) => {
      const base = baseById.get(sectionId);
      const head = headById.get(sectionId);
      if (!base && head) return { sectionId, status: "added" as const };
      if (base && !head) return { sectionId, status: "deleted" as const };
      if (base && head && base.markdown !== head.markdown) return { sectionId, status: "modified" as const };
      return { sectionId, status: "unchanged" as const };
    })
    .filter(isChangedSection);
}

function isChangedSection(change: InternalSectionChange): change is SectionChange {
  return change.status !== "unchanged";
}
