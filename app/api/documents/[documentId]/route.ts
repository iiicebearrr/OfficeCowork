import { NextResponse } from "next/server";

import { getDevUserId } from "@/src/lib/auth/dev-session";
import {
  DocumentTrashError,
  trashDocument,
} from "@/src/lib/documents/trash";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await params;
  const actorUserId = await getDevUserId();

  try {
    const document = await trashDocument({
      documentId,
      actorUserId,
    });

    return NextResponse.json({
      document: {
        id: document.id,
        deletedAt: document.deletedAt?.toISOString() ?? null,
        trashExpiresAt: document.trashExpiresAt?.toISOString() ?? null,
      },
    });
  } catch (error) {
    if (error instanceof DocumentTrashError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    throw error;
  }
}
