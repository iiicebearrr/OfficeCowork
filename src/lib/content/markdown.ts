import matter from "gray-matter";

export interface SectionMarkdown {
  frontmatter: {
    sectionId: string;
    title: string;
    level: number;
    sourceStyle?: string;
  };
  body: string;
}

export function parseSectionMarkdown(markdown: string): SectionMarkdown {
  const parsed = matter(markdown);

  return {
    frontmatter: {
      sectionId: String(parsed.data.sectionId),
      title: String(parsed.data.title),
      level: Number(parsed.data.level),
      sourceStyle:
        parsed.data.sourceStyle === undefined ? undefined : String(parsed.data.sourceStyle),
    },
    body: parsed.content.startsWith("\n") ? parsed.content.slice(1) : parsed.content,
  };
}

export function serializeSectionMarkdown(section: SectionMarkdown): string {
  const frontmatter = section.frontmatter.sourceStyle
    ? section.frontmatter
    : {
        sectionId: section.frontmatter.sectionId,
        title: section.frontmatter.title,
        level: section.frontmatter.level,
      };
  const serialized = matter.stringify(`\n${section.body}`, frontmatter);

  return section.body.endsWith("\n") ? serialized : serialized.replace(/\n$/, "");
}
