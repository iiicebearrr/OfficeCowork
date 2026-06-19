import { NextResponse } from "next/server";

import { applySectionPatch } from "@/src/lib/agent/patch";
import { MockAgentProvider } from "@/src/lib/agent/provider";
import { createMarkdownDiff } from "@/src/lib/agent/section-diff";

export async function POST(request: Request) {
  const body = await request.json();
  if (!body.instruction || !body.sectionMarkdown) {
    return NextResponse.json(
      { error: "instruction and sectionMarkdown are required" },
      { status: 400 },
    );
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
