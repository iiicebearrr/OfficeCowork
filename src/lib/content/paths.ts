import path from "node:path";

export function contentRoot() {
  return process.env.CONTENT_ROOT ?? path.join(process.cwd(), "storage", "documents");
}

export function documentRepoPath(documentId: string) {
  return path.join(contentRoot(), documentId);
}

export function manifestPath(repoPath: string) {
  return path.join(repoPath, "document.json");
}

export function sectionPath(repoPath: string, filename: string) {
  return path.join(repoPath, "sections", filename);
}
