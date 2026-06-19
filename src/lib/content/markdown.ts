import matter from "gray-matter";
import { z } from "zod";

export interface SectionMarkdown {
  frontmatter: {
    sectionId: string;
    title: string;
    level: number;
    sourceStyle?: string;
  };
  body: string;
}

const headingLevelSchema = z.union([
  z.number().int().min(1).max(6),
  z.string().regex(/^[1-6]$/).transform((value) => Number(value)),
]);

const sectionFrontmatterSchema = z.object({
  sectionId: z.string().min(1),
  title: z.string().min(1),
  level: headingLevelSchema,
  sourceStyle: z.string().min(1).optional(),
});

export function parseSectionMarkdown(markdown: string): SectionMarkdown {
  const parsed = matter(markdown);
  const frontmatter = sectionFrontmatterSchema.safeParse(parsed.data);

  if (!frontmatter.success) {
    throw new Error(
      `Invalid section frontmatter: ${frontmatter.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ")}`,
    );
  }

  return {
    frontmatter: frontmatter.data,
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
