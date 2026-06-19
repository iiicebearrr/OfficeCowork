import { enqueueJob } from "@/src/lib/jobs/queue";

export async function requestPreviewAfterAutosave(input: {
  documentId: string;
  branchId: string;
  sectionId: string;
  userId: string;
}) {
  return enqueueJob({
    type: "preview_build",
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
  reviewId: string;
  userId: string;
}) {
  return enqueueJob({
    type: "git_merge",
    createdByUserId: input.userId,
    payload: {
      reviewId: input.reviewId,
    },
  });
}
