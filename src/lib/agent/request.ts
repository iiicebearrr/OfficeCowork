import { z } from "zod";

export const MAX_AGENT_INSTRUCTION_LENGTH = 4_000;
export const MAX_AGENT_SECTION_MARKDOWN_LENGTH = 200_000;
export const MAX_AGENT_SELECTED_TEXT_LENGTH = 20_000;
export const MAX_AGENT_MATERIALS = 20;
export const MAX_AGENT_MATERIAL_FILENAME_LENGTH = 255;
export const MAX_AGENT_MATERIAL_TEXT_LENGTH = 50_000;

const requiredNonEmptyString = z.string().refine(
  (value) => value.trim().length > 0,
  "Required",
);

const agentMaterialSchema = z.object({
  filename: requiredNonEmptyString.max(MAX_AGENT_MATERIAL_FILENAME_LENGTH),
  text: z.string().max(MAX_AGENT_MATERIAL_TEXT_LENGTH),
}).strict();

const agentSectionDiffRequestSchema = z.object({
  documentId: requiredNonEmptyString,
  sectionId: requiredNonEmptyString,
  branchId: requiredNonEmptyString.optional(),
  instruction: requiredNonEmptyString.max(MAX_AGENT_INSTRUCTION_LENGTH),
  selectedText: z.string().max(MAX_AGENT_SELECTED_TEXT_LENGTH).optional(),
  sectionMarkdown: requiredNonEmptyString.max(MAX_AGENT_SECTION_MARKDOWN_LENGTH),
  materials: z.array(agentMaterialSchema).max(MAX_AGENT_MATERIALS).optional()
    .default([]),
}).strict();

export type AgentSectionDiffRequest = z.infer<
  typeof agentSectionDiffRequestSchema
>;

export type AgentSectionDiffRequestParseResult =
  | { ok: true; body: AgentSectionDiffRequest }
  | { ok: false; status: 400 | 413; message: string };

export function parseAgentSectionDiffRequest(
  body: unknown,
): AgentSectionDiffRequestParseResult {
  const parsed = agentSectionDiffRequestSchema.safeParse(body);

  if (parsed.success) {
    return { ok: true, body: parsed.data };
  }

  return {
    ok: false,
    status: hasOversizedValue(parsed.error.issues) ? 413 : 400,
    message: parsed.error.issues[0]?.message ?? "Invalid request body",
  };
}

function hasOversizedValue(issues: z.core.$ZodIssue[]) {
  return issues.some((issue) => issue.code === "too_big");
}
