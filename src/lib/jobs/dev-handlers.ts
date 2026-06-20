import { readFile } from "node:fs/promises";
import { documentManifestSchema } from "@/src/lib/domain/schemas";
import type { DocumentManifest, JobType } from "@/src/lib/domain/types";
import { documentRepoPath, manifestPath, sectionPath } from "@/src/lib/content/paths";
import { resolveDocumentBranch } from "@/src/lib/documents/branches";
import { DocumentRepo } from "@/src/lib/git/document-repo";
import { splitOfficeOutlineIntoSections } from "@/src/lib/import/docx-importer";
import { readDocxOutline } from "@/src/lib/import/officecli";
import { buildDocxPreview } from "@/src/lib/preview/docx-preview";
import { persistPreviewSnapshot } from "@/src/lib/preview/snapshots";
import type { JobHandler, QueuedJob } from "@/src/lib/jobs/types";
import { prisma } from "@/src/lib/prisma";

export interface RegisterableJobRunner {
  register<TPayload = unknown>(
    type: QueuedJob<TPayload>["type"],
    handler: JobHandler<TPayload>,
  ): void;
}

export function registerDevWorkerHandlers<TRunner extends RegisterableJobRunner>(runner: TRunner) {
  for (const [type, handler] of Object.entries(devWorkerHandlers) as Array<[JobType, JobHandler]>) {
    runner.register(type, handler);
  }

  return runner;
}

export async function handleDocxImportJob(job: QueuedJob) {
  const payload = asRecord(job.payload);
  const documentId = requiredString(payload.documentId);
  const uploadPath = requiredString(payload.uploadPath);

  if (!documentId || !uploadPath) {
    throw new Error("docx_import payload requires documentId and uploadPath");
  }

  const outline = await readDocxOutline(uploadPath);
  const sections = splitOfficeOutlineIntoSections(outline);

  return {
    ok: true,
    type: "docx_import" as const,
    documentId,
    uploadPath,
    sectionCount: sections.length,
    sections,
  };
}

export async function handlePreviewBuildJob(job: QueuedJob) {
  const payload = asRecord(job.payload);
  const documentId = requiredString(payload.documentId);

  if (!documentId) {
    throw new Error("preview_build payload requires documentId");
  }

  const branchId = requiredString(payload.branchId) ?? "main";
  const revision = requiredString(payload.revision) ?? "latest";
  const preview = await loadPreviewSource(documentId, branchId, payload);
  const docx = await buildDocxPreview(preview);
  const snapshot = await persistPreviewSnapshot({
    documentId,
    branchId,
    revision,
    docx,
  });

  return {
    ok: true,
    type: "preview_build" as const,
    documentId,
    branchId,
    revision,
    snapshotPath: snapshot.filePath,
    bytes: snapshot.size,
    source: preview.source,
  };
}

export async function handleGitCheckpointJob(job: QueuedJob) {
  const payload = asRecord(job.payload);

  return {
    ok: true,
    type: "git_checkpoint" as const,
    handledBy: "dev-worker",
    documentId: optionalString(payload.documentId),
    branchId: optionalString(payload.branchId),
    checkpoint: "stubbed",
  };
}

export async function handleGitMergeJob(job: QueuedJob) {
  const payload = asRecord(job.payload);
  const reviewId = requiredString(payload.reviewId);

  if (!reviewId) {
    throw new Error("git_merge payload requires reviewId");
  }

  const review = await prisma.review.findUnique({
    where: { id: reviewId },
    include: {
      branch: true,
      document: true,
    },
  });

  if (!review) {
    throw new Error(`Review ${reviewId} not found`);
  }

  if (review.status !== "approved") {
    throw new Error(`Review ${reviewId} must be approved before merge`);
  }

  const repo = new DocumentRepo(review.document.repoPath);
  await repo.checkout("main");
  await repo.merge(review.branch.name);
  const headCommit = await repo.headCommit();

  await prisma.$transaction([
    prisma.branch.update({
      where: { id: review.branchId },
      data: {
        status: "merged",
        headCommit,
      },
    }),
    prisma.review.update({
      where: { id: review.id },
      data: {
        status: "merged",
        mergedAt: new Date(),
      },
    }),
  ]);

  return {
    ok: true,
    type: "git_merge" as const,
    handledBy: "dev-worker",
    reviewId,
    documentId: review.documentId,
    branchId: review.branchId,
    headCommit,
  };
}

export async function handleAgentSectionDiffJob(job: QueuedJob) {
  const payload = asRecord(job.payload);

  return {
    ok: true,
    type: "agent_section_diff" as const,
    handledBy: "dev-worker",
    sectionId: optionalString(payload.sectionId),
    diff: "stubbed",
  };
}

export async function handleDocxCompareJob(job: QueuedJob) {
  const payload = asRecord(job.payload);
  const acceptedSectionIds = Array.isArray(payload.acceptedSectionIds)
    ? payload.acceptedSectionIds.filter((value): value is string => typeof value === "string")
    : [];

  return {
    ok: true,
    type: "docx_compare" as const,
    handledBy: "dev-worker",
    importId: optionalString(payload.importId),
    acceptedSectionCount: acceptedSectionIds.length,
  };
}

const devWorkerHandlers = {
  docx_import: handleDocxImportJob,
  preview_build: handlePreviewBuildJob,
  git_checkpoint: handleGitCheckpointJob,
  git_merge: handleGitMergeJob,
  agent_section_diff: handleAgentSectionDiffJob,
  docx_compare: handleDocxCompareJob,
} satisfies Record<JobType, JobHandler>;

export const supportedDevWorkerJobTypes = Object.keys(devWorkerHandlers) as JobType[];

async function loadPreviewSource(
  documentId: string,
  branchId: string,
  payload: Record<string, unknown>,
) {
  try {
    return await loadPreviewSourceFromWorkspace(documentId, branchId);
  } catch {
    return createPayloadPreviewSource(documentId, branchId, payload);
  }
}

async function loadPreviewSourceFromWorkspace(documentId: string, branchId: string) {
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
    source: "manifest" as const,
  };
}

function createPayloadPreviewSource(
  documentId: string,
  branchId: string,
  payload: Record<string, unknown>,
) {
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
    source: "payload" as const,
  };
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

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function requiredString(value: unknown) {
  const normalized = optionalString(value);

  return normalized && normalized.length > 0 ? normalized : null;
}

function optionalString(value: unknown) {
  return typeof value === "string" ? value.trim() : null;
}
