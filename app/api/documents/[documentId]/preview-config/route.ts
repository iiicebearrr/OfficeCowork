import { NextResponse } from "next/server";
import { createOnlyOfficeViewConfig } from "@/src/lib/preview/onlyoffice-config";

export async function GET(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const params = await context.params;
  const url = new URL(request.url);
  const documentId = requireValue(params.documentId, "documentId");
  const branchId = requireValue(url.searchParams.get("branchId") ?? "main", "branchId");
  const revision = requireValue(url.searchParams.get("revision") ?? "latest", "revision");

  if (!documentId.ok) {
    return NextResponse.json({ error: documentId.error }, { status: 400 });
  }
  if (!branchId.ok) {
    return NextResponse.json({ error: branchId.error }, { status: 400 });
  }
  if (!revision.ok) {
    return NextResponse.json({ error: revision.error }, { status: 400 });
  }

  const snapshotUrl = `${process.env.APP_PUBLIC_URL ?? "http://localhost:3000"}/api/snapshots/${encodeURIComponent(documentId.value)}/${encodeURIComponent(branchId.value)}/${encodeURIComponent(revision.value)}/preview.docx`;

  return NextResponse.json(createOnlyOfficeViewConfig({
    documentId: documentId.value,
    branchId: branchId.value,
    revision: revision.value,
    title: `${documentId.value}.docx`,
    url: snapshotUrl,
  }));
}

function requireValue(value: string, name: string) {
  const trimmed = value.trim();

  if (trimmed === "") {
    return { ok: false as const, error: `${name} is required` };
  }

  return { ok: true as const, value: trimmed };
}
