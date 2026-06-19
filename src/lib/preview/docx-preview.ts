import { Document, Packer, Paragraph, TextRun } from "docx";
import type { DocumentManifest } from "@/src/lib/domain/types";

export async function buildDocxPreview(input: {
  manifest: DocumentManifest;
  sectionMarkdown: Array<{ sectionId: string; markdown: string }>;
}) {
  const paragraphs = input.sectionMarkdown.flatMap((section) =>
    section.markdown
      .split("\n")
      .filter((line) => line.trim().length > 0)
      .map((line) => new Paragraph({
        children: [new TextRun(line.replace(/^#{1,6}\s+/, ""))],
      })),
  );

  const doc = new Document({
    sections: [{ children: paragraphs }],
  });

  return Packer.toBuffer(doc);
}
