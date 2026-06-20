import { readFile } from "node:fs/promises";
import { documentManifestSchema } from "@/src/lib/domain/schemas";
import type { DocumentManifest } from "@/src/lib/domain/types";
import { documentRepoPath, manifestPath, sectionPath } from "@/src/lib/content/paths";
import { resolveDocumentBranch } from "@/src/lib/documents/branches";
import { DocumentRepo } from "@/src/lib/git/document-repo";

export interface PreviewSource {
  manifest: DocumentManifest;
  sectionMarkdown: Array<{ sectionId: string; markdown: string }>;
  source: "manifest" | "payload";
}

export async function loadPreviewSourceFromWorkspace(
  documentId: string,
  branchId: string,
): Promise<PreviewSource> {
  const repoPath = documentRepoPath(documentId);
  const repo = new DocumentRepo(repoPath);
  const branch = await resolveDocumentBranch({
    documentId,
    branchIdOrName: branchId,
  });
  await repo.checkout(branch?.name ?? branchId);

  const manifest = documentManifestSchema.parse(
    JSON.parse(await readFile(manifestPath(repoPath), "utf8")),
  );
  const sectionMarkdown = await Promise.all(
    manifest.sections.map(async (section) => ({
      sectionId: section.id,
      markdown: await readFile(sectionPath(repoPath, section.filename), "utf8"),
    })),
  );

  return {
    manifest,
    sectionMarkdown,
    source: "manifest",
  };
}

export function createPayloadPreviewSource(
  documentId: string,
  branchId: string,
  payload: Record<string, unknown>,
): PreviewSource {
  const title = optionalString(payload.title) ?? `Preview ${documentId}`;
  const sectionMarkdown = payloadSectionMarkdown(payload, title, documentId, branchId);
  const manifest: DocumentManifest = {
    schemaVersion: 1,
    documentId,
    title,
    sections: sectionMarkdown.map((section, index) => ({
      id: section.sectionId,
      title: index === 0 ? title : `Section ${index + 1}`,
      level: 1,
      filename: `${String(index + 1).padStart(4, "0")}-${section.sectionId}.md`,
      titlePath: [index === 0 ? title : `Section ${index + 1}`],
    })),
    assets: [],
  };

  return {
    manifest,
    sectionMarkdown,
    source: "payload",
  };
}

export async function loadPreviewSource(
  documentId: string,
  branchId: string,
  payload: Record<string, unknown> = {},
): Promise<PreviewSource> {
  try {
    return await loadPreviewSourceFromWorkspace(documentId, branchId);
  } catch {
    return createPayloadPreviewSource(documentId, branchId, payload);
  }
}

function payloadSectionMarkdown(
  payload: Record<string, unknown>,
  title: string,
  documentId: string,
  branchId: string,
) {
  if (Array.isArray(payload.sectionMarkdown)) {
    const sections = payload.sectionMarkdown.flatMap((section, index) => {
      if (typeof section !== "object" || section === null) {
        return [];
      }

      const record = section as Record<string, unknown>;
      const markdown = optionalString(record.markdown);

      if (!markdown) {
        return [];
      }

      return [{
        sectionId: optionalString(record.sectionId) ?? `payload_${index + 1}`,
        markdown,
      }];
    });

    if (sections.length > 0) {
      return sections;
    }
  }

  return [{
    sectionId: "payload_preview",
    markdown: optionalString(payload.markdown)
      ?? `# ${title}\n\nGenerated preview for ${documentId} on ${branchId}.`,
  }];
}

function optionalString(value: unknown) {
  return typeof value === "string" ? value.trim() : null;
}
