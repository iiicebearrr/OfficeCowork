import { NextResponse } from "next/server";

import { getDevUserId } from "@/src/lib/auth/dev-session";
import {
  DocumentFolderError,
  moveDocumentFolder,
} from "@/src/lib/documents/folders";
import { readJsonObject } from "@/src/lib/http/json";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ folderId: string }> },
) {
  const { folderId } = await params;
  const body = await readJsonObject(request);
  const userId = await getDevUserId();

  try {
    const folder = await moveDocumentFolder({
      folderId,
      parentId: body && typeof body.parentId === "string" ? body.parentId : null,
      sortOrder: body && typeof body.sortOrder === "number" ? body.sortOrder : null,
      actorUserId: userId,
    });

    return NextResponse.json({
      folder: {
        id: folder.id,
        parentId: folder.parentId,
        sortOrder: folder.sortOrder,
      },
    });
  } catch (error) {
    if (error instanceof DocumentFolderError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    throw error;
  }
}
