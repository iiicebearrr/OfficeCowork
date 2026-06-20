import { enqueueJob } from "@/src/lib/jobs/queue";

export async function requestPreviewAfterAutosave(input: {
  documentId: string;
  branchId: string;
  sectionId: string;
  userId: string;
}) {
  return enqueueJob({
    type: "preview_build",
    documentId: input.documentId,
    createdByUserId: input.userId,
    payload: {
      documentId: input.documentId,
      branchId: input.branchId,
      reason: "autosave",
      sectionId: input.sectionId,
    },
  });
}

export async function requestReviewMerge(input: {
  documentId: string;
  reviewId: string;
  userId: string;
}) {
  return enqueueJob({
    type: "git_merge",
    documentId: input.documentId,
    createdByUserId: input.userId,
    payload: {
      reviewId: input.reviewId,
    },
  });
}
