import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import {
  acquireSectionLock,
  SectionLockConflictError,
} from "@/src/lib/sections/locks";

interface LockRequestBody {
  documentId: string;
  branchId: string;
  sectionId: string;
}

const invalidLockRequestBody = {
  error: "documentId, branchId, and sectionId are required",
};

export async function POST(request: Request) {
  const body = parseLockRequestBody(await readJson(request));

  if (!body) {
    return NextResponse.json(invalidLockRequestBody, { status: 400 });
  }

  const userId = await getDevUserId();

  try {
    const result = await acquireSectionLock({
      documentId: body.documentId,
      branchId: body.branchId,
      sectionId: body.sectionId,
      userId,
    });

    return NextResponse.json({ lock: result.lock });
  } catch (error) {
    if (error instanceof SectionLockConflictError) {
      return NextResponse.json({
        error: "section_lock_conflict",
        message: error.message,
        lock: error.lock,
      }, { status: error.status });
    }

    if (isDatabaseInitializationError(error)) {
      return NextResponse.json({
        error: "database_unavailable",
        message: "Database is not configured. Set DATABASE_URL before acquiring section locks.",
      }, { status: 503 });
    }

    throw error;
  }
}

async function readJson(request: Request) {
  try {
    return await request.json() as unknown;
  } catch {
    return null;
  }
}

function parseLockRequestBody(body: unknown): LockRequestBody | null {
  if (!body || typeof body !== "object") {
    return null;
  }

  const candidate = body as Record<string, unknown>;

  if (
    !isNonEmptyString(candidate.documentId)
    || !isNonEmptyString(candidate.branchId)
    || !isNonEmptyString(candidate.sectionId)
  ) {
    return null;
  }

  return {
    documentId: candidate.documentId.trim(),
    branchId: candidate.branchId.trim(),
    sectionId: candidate.sectionId.trim(),
  };
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isDatabaseInitializationError(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }

  const name = "name" in error ? String(error.name) : "";
  const message = error instanceof Error
    ? error.message
    : "message" in error
      ? String(error.message)
      : "";

  return name === "PrismaClientInitializationError"
    || message.includes("Environment variable not found: DATABASE_URL");
}
