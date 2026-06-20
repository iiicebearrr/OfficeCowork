import { prisma } from "@/src/lib/prisma";

export interface ResolvedDocumentBranch {
  id: string;
  name: string;
  status: string;
}

export interface DocumentBranchListItem {
  id: string;
  name: string;
  owner: {
    id: string;
    name: string;
    email: string;
  };
  status: string;
  headCommit: string | null;
  baseCommit: string;
  createdAt: string;
  updatedAt: string;
}

export async function resolveDocumentBranch(input: {
  documentId: string;
  branchIdOrName: string;
}): Promise<ResolvedDocumentBranch | null> {
  const documentId = input.documentId.trim();
  const branchIdOrName = input.branchIdOrName.trim();

  if (!documentId || !branchIdOrName) {
    return null;
  }

  return prisma.branch.findFirst({
    where: {
      documentId,
      OR: [
        { id: branchIdOrName },
        { name: branchIdOrName },
      ],
    },
  });
}

export async function listDocumentBranches(documentId: string): Promise<DocumentBranchListItem[]> {
  const trimmedDocumentId = documentId.trim();

  if (!trimmedDocumentId) {
    return [];
  }

  const branches = await prisma.branch.findMany({
    where: { documentId: trimmedDocumentId },
    select: {
      id: true,
      name: true,
      owner: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      status: true,
      headCommit: true,
      baseCommit: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: [
      { status: "asc" },
      { updatedAt: "desc" },
      { name: "asc" },
    ],
  });

  return branches.map((branch) => ({
    id: branch.id,
    name: branch.name,
    owner: {
      id: branch.owner.id,
      name: branch.owner.name,
      email: branch.owner.email,
    },
    status: branch.status,
    headCommit: branch.headCommit,
    baseCommit: branch.baseCommit,
    createdAt: branch.createdAt.toISOString(),
    updatedAt: branch.updatedAt.toISOString(),
  }));
}
