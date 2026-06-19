import { NextResponse } from "next/server";
import { createOnlyOfficeViewConfig } from "@/src/lib/preview/onlyoffice-config";

export async function GET(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await context.params;
  const url = new URL(request.url);
  const branchId = url.searchParams.get("branchId") ?? "main";
  const revision = url.searchParams.get("revision") ?? "latest";
  const snapshotUrl = `${process.env.APP_PUBLIC_URL ?? "http://localhost:3000"}/api/snapshots/${documentId}/${branchId}/${revision}/preview.docx`;

  return NextResponse.json(createOnlyOfficeViewConfig({
    documentId,
    branchId,
    revision,
    title: `${documentId}.docx`,
    url: snapshotUrl,
  }));
}
