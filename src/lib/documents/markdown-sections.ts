import type { InitialSectionInput } from "@/src/lib/content/manifest";

const headingPattern = /^(#{1,6})\s+(.+?)\s*#*\s*$/;

export function splitMarkdownIntoSectionInputs(input: {
  title: string;
  markdown: string;
}): InitialSectionInput[] {
  const title = normalizedTitle(input.title);
  const normalizedMarkdown = normalizeLineEndings(input.markdown).trimEnd();
  const lines = normalizedMarkdown ? normalizedMarkdown.split("\n") : [];
  const headingIndexes = lines.flatMap((line, index) => (
    headingPattern.test(line) ? [index] : []
  ));

  if (headingIndexes.length === 0) {
    return [{
      id: "sec_1",
      title,
      level: 1,
      markdown: `# ${title}\n\n${normalizedMarkdown || "Start writing here."}\n`,
    }];
  }

  return headingIndexes.map((lineIndex, index) => {
    const match = lines[lineIndex].match(headingPattern);
    const nextHeadingIndex = headingIndexes[index + 1] ?? lines.length;
    const markdown = lines.slice(lineIndex, nextHeadingIndex).join("\n").trimEnd();

    return {
      id: `sec_${index + 1}`,
      title: match?.[2]?.trim() || `${title} ${index + 1}`,
      level: normalizedHeadingLevel(
        match?.[1]?.length ?? 1,
        index === 0 ? 0 : headingLevel(lines[headingIndexes[index - 1]]),
      ),
      markdown: `${markdown}\n`,
    };
  });
}

function normalizedTitle(title: string) {
  return title.trim() || "Untitled Document";
}

function normalizeLineEndings(markdown: string) {
  return markdown.replace(/\r\n?/g, "\n");
}

function headingLevel(line: string) {
  return line.match(headingPattern)?.[1]?.length ?? 1;
}

function normalizedHeadingLevel(level: number, previousLevel: number) {
  if (previousLevel === 0) {
    return 1;
  }

  return Math.min(level, previousLevel + 1);
}
