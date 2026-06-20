import type { JobType } from "@/src/lib/domain/types";
import { documentRepoPath } from "@/src/lib/content/paths";
import { resolveDocumentBranch } from "@/src/lib/documents/branches";
import { DocumentRepo } from "@/src/lib/git/document-repo";
import { splitOfficeOutlineIntoSections } from "@/src/lib/import/docx-importer";
import {
  applyAcceptedImportSections,
  buildAndPersistImportComparison,
} from "@/src/lib/import/import-sessions";
import { readDocxOutline } from "@/src/lib/import/officecli";
import { buildDocxPreview } from "@/src/lib/preview/docx-preview";
import { loadPreviewSource } from "@/src/lib/preview/source";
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
  const importId = optionalString(payload.importId);
  const comparison = importId
    ? await buildAndPersistImportComparison({
      importId,
      sections,
    })
    : null;

  return {
    ok: true,
    type: "docx_import" as const,
    documentId,
    ...(importId ? { importId } : {}),
    uploadPath,
    sectionCount: sections.length,
    sections,
    comparison,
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
  const documentId = requiredString(payload.documentId);
  const branchId = requiredString(payload.branchId);

  if (!documentId || !branchId) {
    throw new Error("git_checkpoint payload requires documentId and branchId");
  }

  const branch = await resolveDocumentBranch({
    documentId,
    branchIdOrName: branchId,
  });

  if (!branch) {
    throw new Error(`Document branch ${branchId} not found`);
  }

  const repo = new DocumentRepo(documentRepoPath(documentId));
  await repo.checkout(branch.name);
  const checkpointCommit = await commitCheckpoint(
    repo,
    optionalString(payload.message) ?? `Checkpoint ${documentId} ${branch.name}`,
  );
  await prisma.branch.update({
    where: { id: branch.id },
    data: { headCommit: checkpointCommit },
  });

  return {
    ok: true,
    type: "git_checkpoint" as const,
    handledBy: "dev-worker",
    documentId,
    branchId: branch.id,
    branchName: branch.name,
    checkpointCommit,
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
  const importId = requiredString(payload.importId);
  const acceptedSectionIds = Array.isArray(payload.acceptedSectionIds)
    ? payload.acceptedSectionIds.filter((value): value is string => typeof value === "string")
    : [];

  if (!importId) {
    throw new Error("docx_compare payload requires importId");
  }

  const result = await applyAcceptedImportSections({
    importId,
    acceptedSectionIds,
  });

  return {
    ok: true,
    type: "docx_compare" as const,
    handledBy: "dev-worker",
    importId,
    acceptedSectionCount: acceptedSectionIds.length,
    commit: result.commit,
    documentId: result.documentId,
    branchId: result.branchId,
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

async function commitCheckpoint(repo: DocumentRepo, message: string) {
  try {
    const commit = await repo.commit(message);
    return commit || repo.headCommit();
  } catch (error) {
    if (!isEmptyCommitError(error)) {
      throw error;
    }

    return repo.headCommit();
  }
}

function isEmptyCommitError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /nothing to commit|no changes added to commit|working tree clean/i.test(message);
}
