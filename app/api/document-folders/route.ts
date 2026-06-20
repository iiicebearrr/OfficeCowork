import { NextResponse } from "next/server";

import { getDevUserId } from "@/src/lib/auth/dev-session";
import {
  createDocumentFolder,
  DocumentFolderError,
} from "@/src/lib/documents/folders";
import { readJsonObject } from "@/src/lib/http/json";

const defaultOrganizationId = "dev-org";

export async function POST(request: Request) {
  const body = await readJsonObject(request);

  if (body === null || typeof body.name !== "string" || !body.name.trim()) {
    return NextResponse.json({ error: "folder name is required" }, { status: 400 });
  }

  const userId = await getDevUserId();

  try {
    const folder = await createDocumentFolder({
      organizationId: process.env.DEV_ORG_ID ?? defaultOrganizationId,
      createdByUserId: userId,
      name: body.name,
      parentId: typeof body.parentId === "string" ? body.parentId : null,
    });

    return NextResponse.json({
      folder: {
        id: folder.id,
        name: folder.name,
        parentId: folder.parentId,
      },
    }, { status: 201 });
  } catch (error) {
    if (error instanceof DocumentFolderError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    throw error;
  }
}
