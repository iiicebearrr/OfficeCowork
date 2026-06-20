import { NextResponse } from "next/server";
import { buildDocxPreview } from "@/src/lib/preview/docx-preview";
import { loadPreviewSourceFromWorkspace } from "@/src/lib/preview/source";
import {
  DOCX_CONTENT_TYPE,
  persistPreviewSnapshot,
  readPreviewSnapshot,
} from "@/src/lib/preview/snapshots";

export async function GET(
  _request: Request,
  context: { params: Promise<{ documentId: string; branchId: string; revision: string }> },
) {
  const params = await context.params;
  const documentId = requireValue(params.documentId, "documentId");
  const branchId = requireValue(params.branchId, "branchId");
  const revision = requireValue(params.revision, "revision");

  if (!documentId.ok) {
    return NextResponse.json({ error: documentId.error }, { status: 400 });
  }
  if (!branchId.ok) {
    return NextResponse.json({ error: branchId.error }, { status: 400 });
  }
  if (!revision.ok) {
    return NextResponse.json({ error: revision.error }, { status: 400 });
  }

  try {
    const snapshotKey = {
      documentId: documentId.value,
      branchId: branchId.value,
      revision: revision.value,
    };
    const docx = await readOrBuildSnapshot(snapshotKey);

    return new Response(bufferToArrayBuffer(docx), {
      headers: {
        "Content-Type": DOCX_CONTENT_TYPE,
        "Content-Length": String(docx.byteLength),
        "Content-Disposition": `attachment; filename="${safeDownloadFilename(documentId.value)}.docx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      return NextResponse.json({ error: "Preview snapshot not found" }, { status: 404 });
    }

    throw error;
  }
}

function requireValue(value: string, name: string) {
  const trimmed = value.trim();

  if (trimmed === "") {
    return { ok: false as const, error: `${name} is required` };
  }

  return { ok: true as const, value: trimmed };
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

async function readOrBuildSnapshot(input: {
  documentId: string;
  branchId: string;
  revision: string;
}) {
  try {
    return await readPreviewSnapshot(input);
  } catch (error) {
    if (!isNodeError(error) || error.code !== "ENOENT" || input.revision !== "latest") {
      throw error;
    }
  }

  let preview;
  try {
    preview = await loadPreviewSourceFromWorkspace(input.documentId, input.branchId);
  } catch (error) {
    if (isMissingPreviewSourceError(error)) {
      throw previewNotFoundError();
    }

    throw error;
  }

  const docx = await buildDocxPreview(preview);
  await persistPreviewSnapshot({
    ...input,
    docx,
  });

  return docx;
}

function safeDownloadFilename(value: string) {
  return value.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 80) || "preview";
}

function bufferToArrayBuffer(buffer: Buffer) {
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

function isMissingPreviewSourceError(error: unknown) {
  if (isNodeError(error) && error.code === "ENOENT") {
    return true;
  }

  return error instanceof Error
    && error.message.includes("directory that does not exist");
}

function previewNotFoundError() {
  const error = new Error("Preview snapshot not found") as NodeJS.ErrnoException;
  error.code = "ENOENT";
  return error;
}
