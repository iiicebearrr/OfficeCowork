import { NextResponse } from "next/server";
import {
  DOCX_CONTENT_TYPE,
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
    const docx = await readPreviewSnapshot({
      documentId: documentId.value,
      branchId: branchId.value,
      revision: revision.value,
    });

    return new Response(docx, {
      headers: {
        "Content-Type": DOCX_CONTENT_TYPE,
        "Content-Length": String(docx.byteLength),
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
