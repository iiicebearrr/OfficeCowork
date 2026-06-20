import { recordAuditEvent } from "@/src/lib/admin/audit-service";
import { prisma } from "@/src/lib/prisma";
import { requirePermission } from "@/src/lib/permissions/service";

export interface ReviewRecord {
  id: string;
  documentId: string;
  branchId: string;
  requestedByUserId: string;
  status: string;
}

interface BranchRecord {
  id: string;
}

export interface ReviewRepository {
  findBranch(input: {
    documentId: string;
    branchId?: string;
  }): Promise<BranchRecord | null>;
  findOpenReview(input: {
    documentId: string;
    branchId: string;
  }): Promise<ReviewRecord | null>;
  findReviewForDocument(input: {
    documentId: string;
    reviewId: string;
  }): Promise<ReviewRecord | null>;
  createReview(input: {
    documentId: string;
    branchId: string;
    requestedByUserId: string;
  }): Promise<ReviewRecord>;
}

export class ReviewWorkflowError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409, options?: ErrorOptions) {
    super(message, options);
    this.name = "ReviewWorkflowError";
  }
}

const defaultBranchNames = ["main", "dev"];

export class PrismaReviewRepository implements ReviewRepository {
  async findBranch(input: { documentId: string; branchId?: string }) {
    if (input.branchId) {
      return prisma.branch.findFirst({
        where: {
          documentId: input.documentId,
          OR: [
            { id: input.branchId },
            { name: input.branchId },
          ],
        },
      });
    }

    for (const branchName of defaultBranchNames) {
      const branch = await prisma.branch.findFirst({
        where: {
          documentId: input.documentId,
          name: branchName,
          status: { in: ["active", "review"] },
        },
      });

      if (branch) {
        return branch;
      }
    }

    return prisma.branch.findFirst({
      where: {
        documentId: input.documentId,
        status: { in: ["active", "review"] },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async findOpenReview(input: { documentId: string; branchId: string }) {
    return prisma.review.findFirst({
      where: {
        documentId: input.documentId,
        branchId: input.branchId,
        status: "open",
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async findReviewForDocument(input: { documentId: string; reviewId: string }) {
    return prisma.review.findFirst({
      where: {
        id: input.reviewId,
        documentId: input.documentId,
      },
    });
  }

  async createReview(input: {
    documentId: string;
    branchId: string;
    requestedByUserId: string;
  }) {
    return prisma.review.create({
      data: {
        documentId: input.documentId,
        branchId: input.branchId,
        requestedByUserId: input.requestedByUserId,
        status: "open",
      },
    });
  }
}

export const prismaReviewRepository = new PrismaReviewRepository();

export async function getOrCreateOpenReview(
  input: {
    documentId: string;
    branchId?: string;
    requestedByUserId: string;
  },
  repository: ReviewRepository = prismaReviewRepository,
) {
  const documentId = input.documentId.trim();
  const branchId = input.branchId?.trim();

  if (!documentId) {
    throw new ReviewWorkflowError("documentId is required", 400);
  }

  const branch = await repository.findBranch({
    documentId,
    branchId: branchId || undefined,
  });

  if (!branch) {
    throw new ReviewWorkflowError("Document branch not found", 404);
  }

  await requirePermission({
    userId: input.requestedByUserId,
    action: "edit",
    target: {
      documentId,
      branchId: branch.id,
    },
    allowDevFallbackWhenNoGrants: true,
  });

  const existingReview = await repository.findOpenReview({
    documentId,
    branchId: branch.id,
  });

  if (existingReview) {
    return existingReview;
  }

  const review = await repository.createReview({
    documentId,
    branchId: branch.id,
    requestedByUserId: input.requestedByUserId,
  });

  await recordAuditEvent({
    documentId,
    userId: input.requestedByUserId,
    action: "review.requested",
    entityType: "review",
    entityId: review.id,
    metadata: {
      branchId: branch.id,
    },
  });

  return review;
}

export async function getMergeableReview(
  input: {
    documentId: string;
    reviewId: string;
  },
  repository: ReviewRepository = prismaReviewRepository,
) {
  const documentId = input.documentId.trim();
  const reviewId = input.reviewId.trim();

  if (!documentId) {
    throw new ReviewWorkflowError("documentId is required", 400);
  }

  if (!reviewId) {
    throw new ReviewWorkflowError("reviewId is required", 400);
  }

  const review = await repository.findReviewForDocument({
    documentId,
    reviewId,
  });

  if (!review) {
    throw new ReviewWorkflowError("Review not found", 404);
  }

  if (review.status !== "approved") {
    throw new ReviewWorkflowError("Review must be approved before merge", 409);
  }

  return review;
}

export async function approveReview(input: {
  documentId: string;
  reviewId: string;
  reviewerUserId: string;
}) {
  const documentId = input.documentId.trim();
  const reviewId = input.reviewId.trim();
  const reviewerUserId = input.reviewerUserId.trim();

  if (!documentId) {
    throw new ReviewWorkflowError("documentId is required", 400);
  }

  if (!reviewId) {
    throw new ReviewWorkflowError("reviewId is required", 400);
  }

  if (!reviewerUserId) {
    throw new ReviewWorkflowError("reviewerUserId is required", 400);
  }

  const review = await prisma.review.findFirst({
    where: {
      id: reviewId,
      documentId,
    },
  });

  if (!review) {
    throw new ReviewWorkflowError("Review not found", 404);
  }

  if (review.status === "merged") {
    throw new ReviewWorkflowError("Merged reviews cannot be approved", 409);
  }

  await requirePermission({
    userId: reviewerUserId,
    action: "review",
    target: {
      documentId,
      branchId: review.branchId,
    },
    allowDevFallbackWhenNoGrants: true,
  });

  const approvedReview = await prisma.review.update({
    where: { id: review.id },
    data: {
      status: "approved",
      reviewerUserId,
    },
  });

  await recordAuditEvent({
    documentId,
    userId: reviewerUserId,
    action: "review.approved",
    entityType: "review",
    entityId: approvedReview.id,
    metadata: {
      branchId: approvedReview.branchId,
    },
  });

  return approvedReview;
}
