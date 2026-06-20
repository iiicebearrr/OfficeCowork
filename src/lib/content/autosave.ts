import { readFile } from "node:fs/promises";
import path from "node:path";
import { documentManifestSchema } from "@/src/lib/domain/schemas";
import { documentRepoPath, manifestPath, sectionPath } from "@/src/lib/content/paths";
import { findSection } from "@/src/lib/content/manifest";
import { DocumentRepo } from "@/src/lib/git/document-repo";

export class SaveSectionMarkdownError extends Error {
  constructor(message: string, readonly status: 400 | 404, options?: ErrorOptions) {
    super(message, options);
    this.name = "SaveSectionMarkdownError";
  }
}

export interface SaveSectionMarkdownInput {
  documentId: string;
  branchId?: string;
  sectionId: string;
  markdown: string;
}

export interface SaveSectionMarkdownResult {
  documentId: string;
  branchId: string;
  sectionId: string;
  filename: string;
}

const defaultBranchId = "main";

export async function saveSectionMarkdown(
  input: SaveSectionMarkdownInput,
): Promise<SaveSectionMarkdownResult> {
  const documentId = input.documentId.trim();
  const branchId = input.branchId?.trim() || defaultBranchId;
  const sectionId = input.sectionId.trim();
  const repoPath = documentRepoPath(documentId);
  const repo = new DocumentRepo(repoPath);

  try {
    await repo.checkout(branchId);
  } catch (error) {
    throw new SaveSectionMarkdownError("Document branch not found", 404, {
      cause: error,
    });
  }

  const manifest = await readManifest(repoPath);
  const section = findSection(manifest, sectionId);

  if (!section) {
    throw new SaveSectionMarkdownError("Section not found", 404);
  }

  sectionPath(repoPath, section.filename);

  await repo.writeFile(path.join("sections", section.filename), input.markdown);

  return {
    documentId,
    branchId,
    sectionId,
    filename: section.filename,
  };
}

async function readManifest(repoPath: string) {
  let raw: string;

  try {
    raw = await readFile(manifestPath(repoPath), "utf8");
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      throw new SaveSectionMarkdownError("Document manifest not found", 404, {
        cause: error,
      });
    }
    throw error;
  }

  try {
    return documentManifestSchema.parse(JSON.parse(raw));
  } catch (error) {
    throw new SaveSectionMarkdownError("Document manifest is invalid", 400, {
      cause: error,
    });
  }
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}
