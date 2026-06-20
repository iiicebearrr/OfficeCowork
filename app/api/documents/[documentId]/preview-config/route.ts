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

  const publicBaseUrl = publicAppBaseUrl(request);
  const snapshotPath = `/api/snapshots/${encodeURIComponent(documentId.value)}/${encodeURIComponent(branchId.value)}/${encodeURIComponent(revision.value)}/preview.docx`;
  const snapshotDownloadUrl = `${publicBaseUrl}${snapshotPath}`;
  const snapshotDocumentUrl = `${onlyOfficeDocumentBaseUrl(publicBaseUrl)}${snapshotPath}`;

  return NextResponse.json({
    ...createOnlyOfficeViewConfig({
      documentId: documentId.value,
      branchId: branchId.value,
      revision: revision.value,
      title: `${documentId.value}.docx`,
      url: snapshotDocumentUrl,
    }),
    snapshotDownloadUrl,
    ...(process.env.ONLYOFFICE_PUBLIC_URL?.trim()
      ? { documentServerUrl: process.env.ONLYOFFICE_PUBLIC_URL.trim() }
      : {}),
  });
}

function requireValue(value: string, name: string) {
  const trimmed = value.trim();

  if (trimmed === "") {
    return { ok: false as const, error: `${name} is required` };
  }

  return { ok: true as const, value: trimmed };
}

function publicAppBaseUrl(request: Request) {
  const configured = process.env.APP_PUBLIC_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  const url = new URL(request.url);
  return url.origin;
}

function onlyOfficeDocumentBaseUrl(publicBaseUrl: string) {
  const configured = process.env.ONLYOFFICE_DOCUMENT_URL_BASE?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  if (!process.env.ONLYOFFICE_PUBLIC_URL?.trim()) {
    return publicBaseUrl;
  }

  const url = new URL(publicBaseUrl);
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
    url.hostname = "host.docker.internal";
  }

  return url.origin;
}
