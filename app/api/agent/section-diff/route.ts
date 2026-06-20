import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { applySectionPatch } from "@/src/lib/agent/patch";
import {
  canDevUserEditAgentSection,
  type AgentSectionPermissionChecker,
} from "@/src/lib/agent/permissions";
import { type AgentProvider, MockAgentProvider } from "@/src/lib/agent/provider";
import {
  parseAgentSectionDiffRequest,
  type AgentSectionDiffRequest,
} from "@/src/lib/agent/request";
import {
  createMarkdownDiff,
  validateAgentPatch,
} from "@/src/lib/agent/section-diff";
import { getDevUserId } from "@/src/lib/auth/dev-session";

interface SectionDiffRouteDependencies {
  getUserId?: () => Promise<string>;
  canEditSection?: AgentSectionPermissionChecker;
  provider?: AgentProvider;
}

const defaultDependencies = {
  getUserId: getDevUserId,
  canEditSection: canDevUserEditAgentSection,
  provider: new MockAgentProvider(),
} satisfies Required<SectionDiffRouteDependencies>;

export const POST = createSectionDiffPostHandler();

export function createSectionDiffPostHandler(
  dependencies: SectionDiffRouteDependencies = {},
) {
  const {
    getUserId,
    canEditSection,
    provider,
  } = { ...defaultDependencies, ...dependencies };

  return async function postAgentSectionDiff(request: Request) {
    const rawBody = await readJson(request);
    const parsed = parseAgentSectionDiffRequest(rawBody);

    if (!parsed.ok) {
      return NextResponse.json({
        error: parsed.status === 413
          ? "agent_section_diff_request_too_large"
          : "invalid_agent_section_diff_request",
        message: parsed.message,
      }, { status: parsed.status });
    }

    const body = parsed.body;
    const userId = await getUserId();
    const allowed = await canEditSection({
      userId,
      documentId: body.documentId,
      sectionId: body.sectionId,
      branchId: body.branchId,
    });

    if (!allowed) {
      return NextResponse.json({
        error: "agent_section_diff_forbidden",
        message: "User cannot edit this section",
      }, { status: 403 });
    }

    const patchResult = await createProviderPatch(provider, body);
    if (!patchResult.ok) {
      return NextResponse.json({
        error: patchResult.error,
        message: patchResult.message,
      }, { status: 502 });
    }

    const replacementResult = applyPatchSafely(body.sectionMarkdown, patchResult.patch);
    if (!replacementResult.ok) {
      return NextResponse.json({
        error: "agent_patch_failed",
        message: replacementResult.message,
      }, { status: 500 });
    }

    const diffResult = createDiffSafely(
      body.sectionMarkdown,
      replacementResult.replacementMarkdown,
    );
    if (!diffResult.ok) {
      return NextResponse.json({
        error: "agent_diff_failed",
        message: diffResult.message,
      }, { status: 500 });
    }

    return NextResponse.json({
      patch: patchResult.patch,
      diff: diffResult.diff,
    });
  };
}

async function readJson(request: Request) {
  try {
    return await request.json() as unknown;
  } catch {
    return null;
  }
}

async function createProviderPatch(
  provider: AgentProvider,
  body: AgentSectionDiffRequest,
) {
  try {
    const providerPatch = await provider.createSectionPatch({
      instruction: body.instruction,
      selectedText: body.selectedText,
      sectionMarkdown: body.sectionMarkdown,
      materials: body.materials,
    });

    return { ok: true as const, patch: validateAgentPatch(providerPatch) };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        ok: false as const,
        error: "agent_provider_invalid_patch",
        message: "Agent provider returned an invalid section patch",
      };
    }

    return {
      ok: false as const,
      error: "agent_provider_failed",
      message: "Agent provider failed to create a section patch",
    };
  }
}

function applyPatchSafely(originalMarkdown: string, patch: unknown) {
  try {
    return {
      ok: true as const,
      replacementMarkdown: applySectionPatch({
        originalMarkdown,
        patch: validateAgentPatch(patch),
      }),
    };
  } catch {
    return {
      ok: false as const,
      message: "Unable to apply agent section patch",
    };
  }
}

function createDiffSafely(
  originalMarkdown: string,
  replacementMarkdown: string,
) {
  try {
    return {
      ok: true as const,
      diff: createMarkdownDiff(originalMarkdown, replacementMarkdown),
    };
  } catch {
    return {
      ok: false as const,
      message: "Unable to create agent section diff",
    };
  }
}
