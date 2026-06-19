import { z } from "zod";

export const sectionPatchSchema = z.object({
  type: z.literal("replace_section"),
  replacementMarkdown: z.string().min(1),
});

export type SectionPatch = z.infer<typeof sectionPatchSchema>;

export function applySectionPatch(input: {
  originalMarkdown: string;
  patch: SectionPatch;
}) {
  sectionPatchSchema.parse(input.patch);
  return input.patch.replacementMarkdown;
}
