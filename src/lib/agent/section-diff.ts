import { diff_match_patch } from "diff-match-patch";

import { sectionPatchSchema, type SectionPatch } from "@/src/lib/agent/patch";

export function validateAgentPatch(patch: unknown): SectionPatch {
  return sectionPatchSchema.parse(patch);
}

export function createMarkdownDiff(
  originalMarkdown: string,
  replacementMarkdown: string,
) {
  const dmp = new diff_match_patch();
  const diffs = dmp.diff_main(originalMarkdown, replacementMarkdown);
  dmp.diff_cleanupSemantic(diffs);
  return diffs.map(([op, text]) => ({ op, text }));
}
