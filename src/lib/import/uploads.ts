import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { contentRoot } from "@/src/lib/content/paths";

export const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const MAX_DOCX_UPLOAD_BYTES = 50 * 1024 * 1024;

const allowedDocxContentTypes = new Set([
  DOCX_CONTENT_TYPE,
  "application/octet-stream",
]);

export interface PersistDocxUploadOptions {
  documentId: string;
  maxBytes?: number;
}

export interface DocxUploadReference {
  documentId: string;
  filename: string;
  uploadPath: string;
  size: number;
  contentType: string;
}

export class UploadValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadValidationError";
  }
}

export function isFileUpload(value: FormDataEntryValue | null): value is File {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as File).name === "string" &&
    typeof (value as File).size === "number" &&
    typeof (value as File).arrayBuffer === "function"
  );
}

export function validateDocxUploadFile(
  file: File,
  options: { maxBytes?: number } = {},
) {
  const maxBytes = options.maxBytes ?? MAX_DOCX_UPLOAD_BYTES;

  if (!file.name.toLowerCase().endsWith(".docx")) {
    throw new UploadValidationError("file must be a .docx document");
  }

  if (file.size === 0) {
    throw new UploadValidationError("file must not be empty");
  }

  if (file.size > maxBytes) {
    throw new UploadValidationError(`file must be ${maxBytes} bytes or smaller`);
  }

  if (file.type !== "" && !allowedDocxContentTypes.has(file.type)) {
    throw new UploadValidationError("file must be a DOCX document");
  }
}

export async function persistDocxUpload(
  file: File,
  options: PersistDocxUploadOptions,
): Promise<DocxUploadReference> {
  validateDocxUploadFile(file, { maxBytes: options.maxBytes });

  const uploadDirectory = documentUploadDirectory(options.documentId);
  await mkdir(uploadDirectory, { recursive: true });

  const uploadPath = resolveInside(
    uploadDirectory,
    `${Date.now()}-${randomUUID()}-${safeFilename(file.name)}`,
    "Upload filename resolves outside upload directory",
  );
  await writeFile(uploadPath, Buffer.from(await file.arrayBuffer()), { flag: "wx" });

  return {
    documentId: options.documentId,
    filename: file.name,
    uploadPath,
    size: file.size,
    contentType: file.type || DOCX_CONTENT_TYPE,
  };
}

function documentUploadDirectory(documentId: string) {
  return resolveInside(uploadRoot(), documentId, "Document id resolves outside upload root");
}

function uploadRoot() {
  return path.resolve(contentRoot(), "..", "uploads");
}

function safeFilename(filename: string) {
  return path.basename(filename).replace(/[^A-Za-z0-9._-]+/g, "_") || "upload.docx";
}

function resolveInside(rootPath: string, relativePath: string, errorMessage: string) {
  const root = path.resolve(rootPath);
  const target = path.resolve(root, relativePath);
  const relativeToRoot = path.relative(root, target);

  if (
    relativeToRoot === "" ||
    relativeToRoot.startsWith("..") ||
    path.isAbsolute(relativeToRoot)
  ) {
    throw new UploadValidationError(errorMessage);
  }

  return target;
}
