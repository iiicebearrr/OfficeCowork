import { notFound } from "next/navigation";
import { WorkbenchShell } from "@/components/workbench/workbench-shell";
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

  return (
    <WorkbenchShell
      branch={workbench.branch}
      documentId={workbench.documentId}
      sections={workbench.sections}
      selectedSectionId={workbench.selectedSectionId}
      title={workbench.title}
    />
  );
}
