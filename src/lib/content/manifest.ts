import GithubSlugger from "github-slugger";
import { documentManifestSchema } from "@/src/lib/domain/schemas";
import type { DocumentManifest, SectionManifestEntry } from "@/src/lib/domain/types";

export interface InitialSectionInput {
  id: string;
  title: string;
  level: number;
  markdown: string;
  sourceStyle?: string;
}

export function createInitialManifest(input: {
  documentId: string;
  title: string;
  sections: InitialSectionInput[];
}): DocumentManifest {
  const slugger = new GithubSlugger();

  const sections: SectionManifestEntry[] = rebuildTitlePaths(input.sections.map((section, index) => {
    const ordinal = String(index + 1).padStart(4, "0");
    const slug = slugger.slug(section.title) || `section-${ordinal}`;

    return {
      id: section.id,
      title: section.title,
      level: section.level,
      filename: `${ordinal}-${slug}.md`,
      titlePath: [],
      sourceStyle: section.sourceStyle,
    };
  }));

  return documentManifestSchema.parse({
    schemaVersion: 1,
    documentId: input.documentId,
    title: input.title,
    sections,
    assets: [],
  });
}

export function renameSectionTitle(
  manifest: DocumentManifest,
  sectionId: string,
  title: string,
): DocumentManifest {
  return documentManifestSchema.parse({
    ...manifest,
    sections: rebuildTitlePaths(
      manifest.sections.map((section) =>
        section.id === sectionId ? { ...section, title } : section,
      ),
    ),
  });
}

export function findSection(manifest: DocumentManifest, sectionId: string) {
  return manifest.sections.find((section) => section.id === sectionId) ?? null;
}

function rebuildTitlePaths(sections: SectionManifestEntry[]) {
  const titleStack: string[] = [];

  return sections.map((section) => {
    const nextAllowedLevel = titleStack.length + 1;

    if (section.level > nextAllowedLevel) {
      throw new Error(
        `Section "${section.title}" skips heading level ${nextAllowedLevel} to ${section.level}`,
      );
    }

    titleStack[section.level - 1] = section.title;
    titleStack.length = section.level;

    return {
      ...section,
      titlePath: [...titleStack],
    };
  });
}
