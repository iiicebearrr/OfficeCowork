import { WorkbenchShell } from "@/components/workbench/workbench-shell";

export default async function DocumentWorkbenchPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const { documentId } = await params;
  return <WorkbenchShell documentId={documentId} />;
}
