import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { contentRoot } from "@/src/lib/content/paths";

export const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export interface PreviewSnapshotKey {
  documentId: string;
  branchId: string;
  revision: string;
}

export interface PersistPreviewSnapshotInput extends PreviewSnapshotKey {
  docx: Buffer | Uint8Array;
}

export function previewSnapshotPath(input: PreviewSnapshotKey) {
  return resolveInside(
    previewSnapshotRoot(),
    path.join(
      safeStorageSegment(input.documentId),
      safeStorageSegment(input.branchId),
      safeStorageSegment(input.revision),
      "preview.docx",
    ),
    "Preview snapshot path resolves outside snapshot root",
  );
}

export async function persistPreviewSnapshot(input: PersistPreviewSnapshotInput) {
  const filePath = previewSnapshotPath(input);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, input.docx);

  return {
    ...snapshotKey(input),
    filePath,
    contentType: DOCX_CONTENT_TYPE,
    size: input.docx.byteLength,
  };
}

export async function readPreviewSnapshot(input: PreviewSnapshotKey) {
  return readFile(previewSnapshotPath(input));
}

function previewSnapshotRoot() {
  return path.resolve(
    process.env.PREVIEW_SNAPSHOT_ROOT ?? path.join(/*turbopackIgnore: true*/ contentRoot(), "..", "snapshots"),
  );
}

function snapshotKey(input: PreviewSnapshotKey): PreviewSnapshotKey {
  return {
    documentId: input.documentId,
    branchId: input.branchId,
    revision: input.revision,
  };
}

function safeStorageSegment(value: string) {
  const trimmed = value.trim();

  if (trimmed.length === 0) {
    throw new Error("Preview snapshot identifiers are required");
  }

  const encoded = encodeURIComponent(trimmed);

  return encoded === "." || encoded.startsWith("..") ? `_${encoded}` : encoded;
}

function resolveInside(rootPath: string, relativePath: string, errorMessage: string) {
  const root = path.resolve(rootPath);
  const target = path.resolve(root, relativePath);
  const relativeToRoot = path.relative(root, target);

  if (
    relativeToRoot === ""
    || relativeToRoot.startsWith("..")
    || path.isAbsolute(relativeToRoot)
  ) {
    throw new Error(errorMessage);
  }

  return target;
}
