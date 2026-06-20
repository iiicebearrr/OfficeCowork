import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import {
  createDocumentFromMarkdown,
  DocumentServiceError,
} from "@/src/lib/documents/service";
import { readJsonObject } from "@/src/lib/http/json";

const defaultOrganizationId = "dev-org";

export async function POST(request: Request) {
  const body = await readJsonObject(request);

  if (body === null || typeof body.title !== "string" || !body.title.trim()) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  if (typeof body.markdown !== "string") {
    return NextResponse.json({ error: "markdown is required" }, { status: 400 });
  }

  const userId = await getDevUserId();

  try {
    const result = await createDocumentFromMarkdown({
      organizationId: process.env.DEV_ORG_ID ?? defaultOrganizationId,
      ownerUserId: userId,
      title: body.title.trim(),
      markdown: body.markdown,
      folderId: typeof body.folderId === "string" ? body.folderId : null,
    });

    return NextResponse.json({
      documentId: result.document.id,
      title: result.document.title,
      branchId: result.editBranch.id,
      branchName: result.editBranch.name,
      workbenchUrl: `/documents/${encodeURIComponent(result.document.id)}/workbench`,
    }, { status: 201 });
  } catch (error) {
    if (error instanceof DocumentServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    throw error;
  }
}
