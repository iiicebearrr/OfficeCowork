import { notFound } from "next/navigation";
import { WorkbenchShell } from "@/components/workbench/workbench-shell";
import { listDocumentBranches } from "@/src/lib/documents/branches";
import { loadDocumentWorkbench } from "@/src/lib/documents/service";

export default async function DocumentWorkbenchPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const { documentId } = await params;
  const workbench = await loadDocumentWorkbench(documentId);

  if (!workbench) {
    notFound();
  }

  const branches = await listDocumentBranches(workbench.documentId);

  return (
    <WorkbenchShell
      branch={workbench.branch}
      branches={branches}
      documentId={workbench.documentId}
      sections={workbench.sections}
      selectedSectionId={workbench.selectedSectionId}
      title={workbench.title}
    />
  );
}
