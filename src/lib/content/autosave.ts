import { readFile } from "node:fs/promises";
import path from "node:path";
import simpleGit from "simple-git";
import { documentManifestSchema } from "@/src/lib/domain/schemas";
import { documentRepoPath, manifestPath, sectionPath } from "@/src/lib/content/paths";
import { findSection } from "@/src/lib/content/manifest";
import { resolveDocumentBranch } from "@/src/lib/documents/branches";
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
  branchName: string;
  sectionId: string;
  filename: string;
  checkpointCommit: string;
}

const defaultBranchId = "main";
const repoSaveQueues = new Map<string, Promise<void>>();

export async function saveSectionMarkdown(
  input: SaveSectionMarkdownInput,
): Promise<SaveSectionMarkdownResult> {
  const documentId = input.documentId.trim();
  const branchId = input.branchId?.trim();
  const sectionId = input.sectionId.trim();
  const repoPath = documentRepoPath(documentId);
  const repo = new DocumentRepo(repoPath);

  if (!branchId) {
    throw new SaveSectionMarkdownError(
      "documentId, branchId, sectionId, and markdown are required",
      400,
    );
  }

  if (branchId === defaultBranchId) {
    throw new SaveSectionMarkdownError("branchId must target a non-main branch", 400);
  }

  const branch = await resolveDocumentBranch({
    documentId,
    branchIdOrName: branchId,
  });

  if (!branch) {
    throw new SaveSectionMarkdownError("Document branch not found", 404);
  }

  if (branch.name === defaultBranchId) {
    throw new SaveSectionMarkdownError("branchId must target a non-main branch", 400);
  }

  return serializeRepoSave(repoPath, async () => {
    try {
      await repo.checkout(branch.name);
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
    const checkpointCommit = await commitAutosave(repo, repoPath, sectionId);

    return {
      documentId,
      branchId: branch.id,
      branchName: branch.name,
      sectionId,
      filename: section.filename,
      checkpointCommit,
    };
  });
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

function serializeRepoSave<T>(repoPath: string, operation: () => Promise<T>) {
  const previous = repoSaveQueues.get(repoPath) ?? Promise.resolve();
  const run = previous.then(operation, operation);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );

  repoSaveQueues.set(repoPath, tail);

  return run.finally(() => {
    if (repoSaveQueues.get(repoPath) === tail) {
      repoSaveQueues.delete(repoPath);
    }
  });
}

async function commitAutosave(repo: DocumentRepo, repoPath: string, sectionId: string) {
  try {
    const commit = await repo.commit(`Autosave section ${sectionId}`);
    return commit || currentHeadCommit(repoPath);
  } catch (error) {
    if (!isEmptyCommitError(error)) {
      throw error;
    }

    return currentHeadCommit(repoPath);
  }
}

async function currentHeadCommit(repoPath: string) {
  return (await simpleGit(repoPath).raw(["rev-parse", "HEAD"])).trim();
}

function isEmptyCommitError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /nothing to commit|no changes added to commit|working tree clean/i.test(message);
}
