import { notFound } from "next/navigation";
import { WorkbenchShell } from "@/components/workbench/workbench-shell";
import { listDocumentBranches } from "@/src/lib/documents/branches";
import { loadDocumentWorkbench } from "@/src/lib/documents/service";
import { getUiCopy, getUiLocale } from "@/src/lib/ui/i18n";

export default async function DocumentWorkbenchPage({
  params,
  searchParams,
}: {
  params: Promise<{ documentId: string }>;
  searchParams?: Promise<{ lang?: string | string[] }>;
}) {
  const { documentId } = await params;
  const query = await searchParams;
  const locale = getUiLocale(Array.isArray(query?.lang) ? query?.lang[0] : query?.lang);
  const copy = getUiCopy(locale);
  const workbench = await loadDocumentWorkbench(documentId);

  if (!workbench) {
    notFound();
  }

  const branches = await listDocumentBranches(workbench.documentId);

  return (
    <WorkbenchShell
      branch={workbench.branch}
      branches={branches}
      copy={copy.workbench}
      documentId={workbench.documentId}
      locale={locale}
      sections={workbench.sections}
      selectedSectionId={workbench.selectedSectionId}
      title={workbench.title}
    />
  );
}
