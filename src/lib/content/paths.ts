import path from "node:path";

export function contentRoot() {
  return path.resolve(
    process.env.CONTENT_ROOT ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "storage", "documents"),
  );
}

export function documentRepoPath(documentId: string) {
  return resolveInside(contentRoot(), documentId, "Document id resolves outside content root");
}

export function manifestPath(repoPath: string) {
  return path.join(repoPath, "document.json");
}

export function sectionPath(repoPath: string, filename: string) {
  return resolveInside(
    path.join(repoPath, "sections"),
    filename,
    "Section filename resolves outside sections directory",
  );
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
    throw new Error(errorMessage);
  }

  return target;
}
