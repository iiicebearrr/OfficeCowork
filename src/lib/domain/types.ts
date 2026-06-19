export type PermissionAction = "view" | "comment" | "edit" | "review" | "merge" | "admin";
export type PermissionScope = "document" | "branch" | "section";
export type BranchStatus = "active" | "review" | "merged" | "conflict" | "closed";
export type JobType = "docx_import" | "preview_build" | "git_checkpoint" | "git_merge" | "agent_section_diff" | "docx_compare";
export type JobStatus = "queued" | "running" | "succeeded" | "failed";
export type SectionCompareStatus = "unchanged" | "added" | "deleted" | "modified" | "unmatched";

export interface SectionManifestEntry {
  id: string;
  title: string;
  level: number;
  filename: string;
  titlePath: string[];
  sourceStyle?: string;
}

export interface DocumentManifest {
  schemaVersion: 1;
  documentId: string;
  title: string;
  sections: SectionManifestEntry[];
  assets: Array<{ id: string; path: string; mimeType: string; sourcePath?: string }>;
  preview?: { revision: string; filename: string; generatedAt: string };
}
