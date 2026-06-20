import { NextResponse } from "next/server";

import {
  DocumentFolderError,
  moveDocumentToFolder,
} from "@/src/lib/documents/folders";
import { readJsonObject } from "@/src/lib/http/json";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await params;
  const body = await readJsonObject(request);

  try {
    const document = await moveDocumentToFolder({
      documentId,
      folderId: body && typeof body.folderId === "string" ? body.folderId : null,
      sortOrder: body && typeof body.sortOrder === "number" ? body.sortOrder : null,
    });

    return NextResponse.json({
      document: {
        id: document.id,
        folderId: document.folderId,
        sortOrder: document.sortOrder,
      },
    });
  } catch (error) {
    if (error instanceof DocumentFolderError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    throw error;
  }
}
