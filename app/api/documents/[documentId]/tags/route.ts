import { NextResponse } from "next/server";

import { getDevUserId } from "@/src/lib/auth/dev-session";
import { readJsonObject } from "@/src/lib/http/json";
import { createVersionTag, VersionTagError } from "@/src/lib/review/version-tags";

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

    throw error;
  }
}
