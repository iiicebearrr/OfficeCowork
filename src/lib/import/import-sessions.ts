import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Prisma } from "@prisma/client";
import simpleGit from "simple-git";
import { z } from "zod";
import { createInitialManifest } from "@/src/lib/content/manifest";
import { manifestPath, sectionPath } from "@/src/lib/content/paths";
import { documentManifestSchema } from "@/src/lib/domain/schemas";
import type { DocumentManifest, SectionCompareStatus, SectionManifestEntry } from "@/src/lib/domain/types";
import { DocumentRepo } from "@/src/lib/git/document-repo";
import type { ImportedSectionDraft } from "@/src/lib/import/docx-importer";
import { classifyImportMerge } from "@/src/lib/import/import-merge";
import { matchImportedSections, type ImportedSectionMatchReason } from "@/src/lib/import/section-match";
import { prisma } from "@/src/lib/prisma";

export interface ImportComparisonSection {
  id: string;
  title: string;
  level: number;
  sourceStyle?: string;
  titlePath: string[];
  status: SectionCompareStatus;
  matchReason: ImportedSectionMatchReason | "deleted";
  currentSectionId: string | null;
  importedSectionId: string | null;
  currentMarkdown?: string;
  importedMarkdown?: string;
  accepted?: boolean;
}

export interface ImportComparison {
  schemaVersion: 1;
  importId: string;
  documentId: string;
  branchId: string;
  sourceFilename: string;
  comparedAt: string;
  sections: ImportComparisonSection[];
  acceptedSectionIds?: string[];
  appliedAt?: string;
  appliedCommit?: string;
}

export class ImportSessionError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409, options?: ErrorOptions) {
    super(message, options);
    this.name = "ImportSessionError";
  }
}

const comparisonSectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  level: z.number().int().min(1).max(6),
  sourceStyle: z.string().optional(),
  titlePath: z.array(z.string().min(1)),
  status: z.enum(["unchanged", "added", "deleted", "modified", "unmatched"]),
  matchReason: z.enum(["id", "title_path", "unmatched", "deleted"]),
  currentSectionId: z.string().min(1).nullable(),
  importedSectionId: z.string().min(1).nullable(),
  currentMarkdown: z.string().optional(),
  importedMarkdown: z.string().optional(),
  accepted: z.boolean().optional(),
});

const importComparisonSchema: z.ZodType<ImportComparison> = z.object({
  schemaVersion: z.literal(1),
  importId: z.string().min(1),
  documentId: z.string().min(1),
  branchId: z.string().min(1),
  sourceFilename: z.string().min(1),
  comparedAt: z.string().datetime(),
  sections: z.array(comparisonSectionSchema),
  acceptedSectionIds: z.array(z.string().min(1)).optional(),
  appliedAt: z.string().datetime().optional(),
  appliedCommit: z.string().min(1).optional(),
});

type ImportSessionWithWorkspace = {
  id: string;
  documentId: string;
  branchId: string;
  sourceFilename: string;
  status: string;
  comparison: unknown;
  document: {
    id: string;
    repoPath: string;
  };
  branch: {
    id: string;
    name: string;
  };
};

export async function buildAndPersistImportComparison(input: {
  importId: string;
  sections: ImportedSectionDraft[];
}) {
  const importSession = await loadImportSession(input.importId);
  const comparison = await buildImportComparison({
    importSession,
    importedSections: input.sections,
  });

  await prisma.importSession.update({
    where: { id: importSession.id },
    data: {
      status: "compared",
      comparison: comparison as unknown as Prisma.InputJsonValue,
    },
  });

  return comparison;
}

export async function applyAcceptedImportSections(input: {
  importId: string;
  acceptedSectionIds: string[];
}) {
  const importSession = await loadImportSession(input.importId);
  if (importSession.status !== "accepting") {
    throw new ImportSessionError("Import session is not accepting changes", 409);
  }

  const comparison = parseImportComparison(importSession.comparison);
  const acceptedSectionIds = normalizeAcceptedSectionIds(input.acceptedSectionIds);

  if (acceptedSectionIds.length === 0) {
    throw new ImportSessionError("acceptedSectionIds must include at least one section", 400);
  }

  const acceptedSections = selectAcceptedSections(comparison, acceptedSectionIds);
  if (acceptedSections.length === 0) {
    throw new ImportSessionError("No accepted sections matched the import comparison", 400);
  }

  const repo = new DocumentRepo(importSession.document.repoPath);
  await repo.checkout(importSession.branch.name);
  const manifest = await readManifest(importSession.document.repoPath);
  const nextManifest = await applySectionsToWorkspace({
    repoPath: importSession.document.repoPath,
    manifest,
    comparison,
    acceptedSectionIds,
  });

  await repo.writeFile("document.json", JSON.stringify(nextManifest, null, 2));
  const commit = await commitOrHead(repo, importSession.document.repoPath, `Apply DOCX import ${importSession.sourceFilename}`);
  const appliedAt = new Date().toISOString();
  const acceptedIds = acceptedSections.map((section) => section.id);
  const nextComparison: ImportComparison = {
    ...comparison,
    acceptedSectionIds: acceptedIds,
    appliedAt,
    appliedCommit: commit,
    sections: comparison.sections.map((section) => ({
      ...section,
      accepted: acceptedIds.includes(section.id)
        || (section.currentSectionId !== null && acceptedIds.includes(section.currentSectionId))
        || (section.importedSectionId !== null && acceptedIds.includes(section.importedSectionId)),
    })),
  };

  await prisma.$transaction(async (tx) => {
    await tx.branch.update({
      where: { id: importSession.branchId },
      data: { headCommit: commit },
    });
    await tx.section.deleteMany({
      where: { documentId: importSession.documentId },
    });
    if (nextManifest.sections.length > 0) {
      await tx.section.createMany({
        data: nextManifest.sections.map((section, index) => ({
          documentId: importSession.documentId,
          sectionId: section.id,
          title: section.title,
          level: section.level,
          filename: section.filename,
          titlePath: section.titlePath,
          orderIndex: index,
        })),
      });
    }
    await tx.importSession.update({
      where: { id: importSession.id },
      data: {
        status: "accepted",
        comparison: nextComparison as unknown as Prisma.InputJsonValue,
      },
    });
  });

  return {
    importId: importSession.id,
    documentId: importSession.documentId,
    branchId: importSession.branchId,
    appliedSectionCount: acceptedSections.length,
    commit,
  };
}

export function parseImportComparison(value: unknown): ImportComparison {
  const parsed = importComparisonSchema.safeParse(value);
  if (!parsed.success) {
    throw new ImportSessionError("Import comparison is not ready", 409, {
      cause: parsed.error,
    });
  }

  return parsed.data;
}

async function buildImportComparison(input: {
  importSession: ImportSessionWithWorkspace;
  importedSections: ImportedSectionDraft[];
}): Promise<ImportComparison> {
  const repo = new DocumentRepo(input.importSession.document.repoPath);
  await repo.checkout(input.importSession.branch.name);
  const manifest = await readManifest(input.importSession.document.repoPath);
  const currentMarkdownBySectionId = new Map<string, string>();

  await Promise.all(manifest.sections.map(async (section) => {
    currentMarkdownBySectionId.set(
      section.id,
      await readSectionMarkdown(input.importSession.document.repoPath, section),
    );
  }));

  const importedSections = withImportedTitlePaths(input.importedSections);
  const matches = matchImportedSections({
    current: manifest.sections.map((section, index) => ({
      id: section.id,
      title: section.title,
      titlePath: section.titlePath,
      index,
    })),
    imported: importedSections.map((section, index) => ({
      id: section.id,
      title: section.title,
      titlePath: section.titlePath,
      index,
    })),
  });
  const matchedCurrentSectionIds = new Set(
    matches.flatMap((match) => match.currentSectionId ? [match.currentSectionId] : []),
  );
  const importedById = new Map(importedSections.map((section) => [section.id, section]));
  const importedComparisonSections = matches.map((match) => {
    const importedSection = importedById.get(match.importedSectionId);
    if (!importedSection) {
      throw new ImportSessionError(`Imported section ${match.importedSectionId} not found`, 400);
    }

    const currentMarkdown = match.currentSectionId
      ? currentMarkdownBySectionId.get(match.currentSectionId)
      : undefined;

    return {
      id: importedSection.id,
      title: importedSection.title,
      level: importedSection.level,
      sourceStyle: importedSection.sourceStyle,
      titlePath: importedSection.titlePath,
      status: classifyImportMerge({
        currentMarkdown,
        importedMarkdown: importedSection.markdown,
      }),
      matchReason: match.reason,
      currentSectionId: match.currentSectionId,
      importedSectionId: importedSection.id,
      ...(currentMarkdown !== undefined ? { currentMarkdown } : {}),
      importedMarkdown: importedSection.markdown,
    } satisfies ImportComparisonSection;
  });
  const deletedSections = manifest.sections
    .filter((section) => !matchedCurrentSectionIds.has(section.id))
    .map((section) => ({
      id: `deleted:${section.id}`,
      title: section.title,
      level: section.level,
      sourceStyle: section.sourceStyle,
      titlePath: section.titlePath,
      status: "deleted" as const,
      matchReason: "deleted" as const,
      currentSectionId: section.id,
      importedSectionId: null,
      currentMarkdown: currentMarkdownBySectionId.get(section.id),
    } satisfies ImportComparisonSection));

  return importComparisonSchema.parse({
    schemaVersion: 1,
    importId: input.importSession.id,
    documentId: input.importSession.documentId,
    branchId: input.importSession.branchId,
    sourceFilename: input.importSession.sourceFilename,
    comparedAt: new Date().toISOString(),
    sections: [...importedComparisonSections, ...deletedSections],
  });
}

async function applySectionsToWorkspace(input: {
  repoPath: string;
  manifest: DocumentManifest;
  comparison: ImportComparison;
  acceptedSectionIds: string[];
}) {
  const currentMarkdownBySectionId = new Map<string, string>();
  await Promise.all(input.manifest.sections.map(async (section) => {
    currentMarkdownBySectionId.set(section.id, await readSectionMarkdown(input.repoPath, section));
  }));

  const currentSectionEntries = input.manifest.sections.map((section) => ({
    id: section.id,
    title: section.title,
    level: section.level,
    sourceStyle: section.sourceStyle,
    markdown: currentMarkdownBySectionId.get(section.id) ?? "",
  }));
  const currentBySectionId = new Map(currentSectionEntries.map((section) => [section.id, section]));
  const acceptedSections = selectAcceptedSections(input.comparison, input.acceptedSectionIds);
  const acceptedComparisonIds = new Set(acceptedSections.map((section) => section.id));
  const nextSectionEntries: typeof currentSectionEntries = [];
  const consumedCurrentSectionIds = new Set<string>();
  const usedSectionIds = new Set(currentSectionEntries.map((section) => section.id));

  for (const section of input.comparison.sections) {
    if (!section.importedSectionId) {
      continue;
    }

    const accepted = acceptedComparisonIds.has(section.id);
    if (section.currentSectionId) {
      const current = currentBySectionId.get(section.currentSectionId);
      if (!current) {
        throw new ImportSessionError(`Current section ${section.currentSectionId} not found`, 404);
      }

      consumedCurrentSectionIds.add(current.id);
      nextSectionEntries.push(accepted
        ? {
          id: current.id,
          title: section.title,
          level: section.level,
          sourceStyle: section.sourceStyle,
          markdown: section.importedMarkdown ?? current.markdown,
        }
        : current);
      continue;
    }

    if (!accepted) {
      continue;
    }

    if (!section.importedMarkdown) {
      throw new ImportSessionError(`Imported section ${section.id} has no markdown`, 400);
    }

    const nextSectionId = uniqueSectionId(section.importedSectionId ?? section.id, usedSectionIds);
    usedSectionIds.add(nextSectionId);
    nextSectionEntries.push({
      id: nextSectionId,
      title: section.title,
      level: section.level,
      sourceStyle: section.sourceStyle,
      markdown: section.importedMarkdown,
    });
  }

  for (const current of currentSectionEntries) {
    if (consumedCurrentSectionIds.has(current.id)) {
      continue;
    }

    const deletion = input.comparison.sections.find((section) => (
      section.status === "deleted" && section.currentSectionId === current.id
    ));
    if (deletion && acceptedComparisonIds.has(deletion.id)) {
      continue;
    }

    nextSectionEntries.push(current);
  }

  const nextManifest = createInitialManifest({
    documentId: input.manifest.documentId,
    title: input.manifest.title,
    sections: nextSectionEntries.map((section) => ({
      id: section.id,
      title: section.title,
      level: section.level,
      sourceStyle: section.sourceStyle,
      markdown: "",
    })),
  });

  const markdownBySectionId = new Map(nextSectionEntries.map((section) => [section.id, section.markdown]));
  await rm(path.join(input.repoPath, "sections"), { recursive: true, force: true });
  await Promise.all(nextManifest.sections.map(async (section) => {
    const targetPath = sectionPath(input.repoPath, section.filename);
    await mkdir(path.dirname(targetPath), { recursive: true });
    await writeFile(targetPath, markdownBySectionId.get(section.id) ?? "");
  }));

  return documentManifestSchema.parse({
    ...nextManifest,
    assets: input.manifest.assets,
    ...(input.manifest.preview ? { preview: input.manifest.preview } : {}),
  });
}

function withImportedTitlePaths(sections: ImportedSectionDraft[]) {
  const manifest = createInitialManifest({
    documentId: "imported",
    title: "Imported",
    sections: sections.map((section) => ({
      id: section.id,
      title: section.title,
      level: section.level,
      markdown: section.markdown,
      sourceStyle: section.sourceStyle,
    })),
  });
  const titlePathsById = new Map(manifest.sections.map((section) => [section.id, section.titlePath]));

  return sections.map((section) => ({
    ...section,
    titlePath: titlePathsById.get(section.id) ?? [section.title],
  }));
}

async function loadImportSession(importId: string): Promise<ImportSessionWithWorkspace> {
  const normalizedImportId = importId.trim();
  if (!normalizedImportId) {
    throw new ImportSessionError("importId is required", 400);
  }

  const importSession = await prisma.importSession.findUnique({
    where: { id: normalizedImportId },
    include: {
      document: {
        select: {
          id: true,
          repoPath: true,
        },
      },
      branch: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!importSession) {
    throw new ImportSessionError("Import session not found", 404);
  }

  return importSession;
}

async function readManifest(repoPath: string) {
  return documentManifestSchema.parse(
    JSON.parse(await readFileUtf8(manifestPath(repoPath))),
  );
}

async function readSectionMarkdown(repoPath: string, section: Pick<SectionManifestEntry, "filename">) {
  return readFileUtf8(sectionPath(repoPath, section.filename));
}

async function readFileUtf8(filePath: string) {
  return readFile(filePath, "utf8");
}

function normalizeAcceptedSectionIds(sectionIds: string[]) {
  return [...new Set(sectionIds.map((sectionId) => sectionId.trim()).filter(Boolean))];
}

function selectAcceptedSections(comparison: ImportComparison, acceptedSectionIds: string[]) {
  const accepted = new Set(acceptedSectionIds);

  return comparison.sections.filter((section) => (
    accepted.has(section.id)
    || (section.currentSectionId !== null && accepted.has(section.currentSectionId))
    || (section.importedSectionId !== null && accepted.has(section.importedSectionId))
  ));
}

function uniqueSectionId(candidateId: string, usedSectionIds: Set<string>) {
  const normalizedCandidateId = candidateId.trim() || "imported_section";
  if (!usedSectionIds.has(normalizedCandidateId)) {
    return normalizedCandidateId;
  }

  for (let suffix = 2; ; suffix += 1) {
    const nextId = `${normalizedCandidateId}_${suffix}`;
    if (!usedSectionIds.has(nextId)) {
      return nextId;
    }
  }
}

async function commitOrHead(repo: DocumentRepo, repoPath: string, message: string) {
  try {
    const commit = await repo.commit(message);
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
