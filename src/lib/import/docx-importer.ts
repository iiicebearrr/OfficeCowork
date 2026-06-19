export type OfficeOutlineNode =
  | { type: "heading"; level: number; text: string; sourceStyle?: string }
  | { type: "paragraph"; text: string }
  | { type: "table"; html: string }
  | { type: "image"; path: string; alt?: string };

export interface ImportedSectionDraft {
  id: string;
  title: string;
  level: number;
  sourceStyle?: string;
  markdown: string;
}

export function splitOfficeOutlineIntoSections(nodes: OfficeOutlineNode[]): ImportedSectionDraft[] {
  const sections: ImportedSectionDraft[] = [];
  let current: ImportedSectionDraft | null = null;

  for (const node of nodes) {
    if (node.type === "heading") {
      current = {
        id: `sec_${sections.length + 1}`,
        title: node.text,
        level: node.level,
        sourceStyle: node.sourceStyle,
        markdown: `${"#".repeat(node.level)} ${node.text}\n\n`,
      };
      sections.push(current);
      continue;
    }

    if (!current) {
      current = {
        id: "sec_1",
        title: "Imported Document",
        level: 1,
        markdown: "# Imported Document\n\n",
      };
      sections.push(current);
    }

    if (node.type === "paragraph") {
      current.markdown += `${node.text}\n\n`;
    }

    if (node.type === "table") {
      current.markdown += `${node.html}\n\n`;
    }

    if (node.type === "image") {
      current.markdown += `![${node.alt ?? ""}](${node.path})\n\n`;
    }
  }

  return sections;
}
