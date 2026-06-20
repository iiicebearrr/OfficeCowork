import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { prisma } from "@/src/lib/prisma";

class ImportAcceptConflictError extends Error {
  constructor() {
    super("import comparison is not ready");
    this.name = "ImportAcceptConflictError";
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ importId: string }> },
) {
  const { importId } = await context.params;
  const importSession = await prisma.importSession.findUnique({
    where: { id: importId },
    select: {
      id: true,
      documentId: true,
      branchId: true,
      status: true,
      sourceFilename: true,
      comparison: true,
    },
  });

  if (!importSession) {
    return NextResponse.json({ error: "import session not found" }, { status: 404 });
  }

  return NextResponse.json({
    import: importSession,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ importId: string }> },
) {
  const userId = await getDevUserId();
  const { importId } = await context.params;
  const body = await parseJsonObject(request);

  if (!body) {
    return NextResponse.json(
      { error: "Request body must be a JSON object" },
      { status: 400 },
    );
  }

  const acceptedSectionIds = parseAcceptedSectionIds(body.acceptedSectionIds);

  if (!acceptedSectionIds) {
    return NextResponse.json(
      { error: "acceptedSectionIds must be an array of non-empty strings" },
      { status: 400 },
    );
  }

  const importSession = await prisma.importSession.findUnique({
    where: { id: importId },
    select: {
      documentId: true,
      status: true,
      comparison: true,
    },
  });

  if (!importSession) {
    return NextResponse.json({ error: "import session not found" }, { status: 404 });
  }

  if (importSession.status !== "compared" || !importSession.comparison) {
    return NextResponse.json(
      { error: "import comparison is not ready" },
      { status: 409 },
    );
  }

  let job: { id: string };

  try {
    job = await prisma.$transaction(async (tx) => {
      const claimed = await tx.importSession.updateMany({
        where: {
          id: importId,
          status: "compared",
        },
        data: {
          status: "accepting",
        },
      });

      if (claimed.count === 0) {
        throw new ImportAcceptConflictError();
      }

      return tx.job.create({
        data: {
          type: "docx_compare",
          documentId: importSession.documentId,
          createdByUserId: userId,
          payload: {
            importId,
            acceptedSectionIds,
          },
        },
      });
    });
  } catch (error) {
    if (error instanceof ImportAcceptConflictError) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 },
      );
    }

    throw error;
  }

  return NextResponse.json({ jobId: job.id });
}

async function parseJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return null;
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return null;
  }

  return body as Record<string, unknown>;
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
