import { NextResponse } from "next/server";

import { getDevUserId } from "@/src/lib/auth/dev-session";
import { readJsonObject } from "@/src/lib/http/json";
import {
  PermissionDeniedError,
  requirePermission,
} from "@/src/lib/permissions/service";
import {
  createVersionTag,
  listVersionTags,
  VersionTagError,
} from "@/src/lib/review/version-tags";

export async function GET(
  _request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await context.params;

  try {
    const tags = await listVersionTags(documentId);
    return NextResponse.json({ tags });
  } catch (error) {
    if (error instanceof VersionTagError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    throw error;
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await context.params;
  const body = await readJsonObject(request);

  if (body === null || typeof body.tagName !== "string" || !body.tagName.trim()) {
    return NextResponse.json({ error: "tagName is required" }, { status: 400 });
  }

  const userId = await getDevUserId();

  try {
    await requirePermission({
      userId,
      action: "merge",
      target: {
        documentId,
      },
      allowDevFallbackWhenNoGrants: true,
    });

    const tag = await createVersionTag({
      documentId,
      tagName: body.tagName,
      createdByUserId: userId,
      releaseNotes: typeof body.releaseNotes === "string" ? body.releaseNotes : null,
    });

    return NextResponse.json({
      tagId: tag.id,
      tagName: tag.tagName,
      commitHash: tag.commitHash,
    }, { status: 201 });
  } catch (error) {
    if (error instanceof VersionTagError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof PermissionDeniedError) {
      return NextResponse.json({ error: "permission_denied" }, { status: error.status });
    }

    throw error;
  }
}
