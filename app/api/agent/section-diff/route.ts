import { NextResponse } from "next/server";

import { applySectionPatch } from "@/src/lib/agent/patch";
import { MockAgentProvider } from "@/src/lib/agent/provider";
import { createMarkdownDiff } from "@/src/lib/agent/section-diff";

interface SectionDiffRequestBody {
  instruction: string;
  selectedText?: string;
  sectionMarkdown: string;
  materials: Array<{ filename: string; text: string }>;
}

const invalidSectionDiffRequestBody = {
  error: "instruction and sectionMarkdown are required",
};

export async function POST(request: Request) {
  const body = parseSectionDiffRequestBody(await readJson(request));
  if (!body) {
    return NextResponse.json(invalidSectionDiffRequestBody, { status: 400 });
  }

  const provider = new MockAgentProvider();
  const patch = await provider.createSectionPatch({
    instruction: body.instruction,
    selectedText: body.selectedText,
    sectionMarkdown: body.sectionMarkdown,
    materials: body.materials ?? [],
  });
  const replacementMarkdown = applySectionPatch({
    originalMarkdown: body.sectionMarkdown,
    patch,
  });

  return NextResponse.json({
    patch,
    diff: createMarkdownDiff(body.sectionMarkdown, replacementMarkdown),
  });
}

async function readJson(request: Request) {
  try {
    return await request.json() as unknown;
  } catch {
    return null;
  }
}

function parseSectionDiffRequestBody(
  body: unknown,
): SectionDiffRequestBody | null {
  if (!body || typeof body !== "object") {
    return null;
  }

  const candidate = body as Record<string, unknown>;

  if (
    !isNonEmptyString(candidate.instruction)
    || !isNonEmptyString(candidate.sectionMarkdown)
  ) {
    return null;
  }

  return {
    instruction: candidate.instruction,
    selectedText: typeof candidate.selectedText === "string"
      ? candidate.selectedText
      : undefined,
    sectionMarkdown: candidate.sectionMarkdown,
    materials: Array.isArray(candidate.materials) ? candidate.materials : [],
  };
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
