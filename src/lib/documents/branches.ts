import { prisma } from "@/src/lib/prisma";

export interface ResolvedDocumentBranch {
  id: string;
  name: string;
  status: string;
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
