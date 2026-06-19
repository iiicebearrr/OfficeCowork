import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { enqueueJob } from "@/src/lib/jobs/queue";

export async function POST(
  request: Request,
  context: { params: Promise<{ importId: string }> },
) {
  const userId = await getDevUserId();
  const { importId } = await context.params;
  const body = await request.json();
  const acceptedSectionIds = parseAcceptedSectionIds(body.acceptedSectionIds);

  if (!acceptedSectionIds) {
    return NextResponse.json(
      { error: "acceptedSectionIds must be an array of non-empty strings" },
      { status: 400 },
    );
  }

  const job = await enqueueJob({
    type: "docx_compare",
    createdByUserId: userId,
    payload: {
      importId,
      acceptedSectionIds,
    },
  });

  return NextResponse.json({ jobId: job.id });
}

function parseAcceptedSectionIds(value: unknown) {
  if (!Array.isArray(value)) {
    return null;
  }

  const sectionIds = value.map((sectionId) => (
    typeof sectionId === "string" ? sectionId.trim() : null
  ));

  return sectionIds.every((sectionId): sectionId is string => Boolean(sectionId))
    ? sectionIds
    : null;
}
