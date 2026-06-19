# OfficeCowork MVP Design

Date: 2026-06-19
Status: Approved for implementation

## Goal

Build an online Office collaboration platform where `.docx` documents are imported into version-controlled Markdown sections. Users edit Markdown only, preview generated Office snapshots through OnlyOffice, use controlled Agent assistance inside authorized sections, and move changes from user branches into the `main` baseline through review, merge, and version tags.

## MVP Scope

The MVP focuses on the Word document collaboration workbench:

- Import `.docx` files.
- Split imported content into heading-based Markdown sections.
- Treat a section as the minimum unit for version control, locking, permission checks, review, import comparison, and Agent edits.
- Auto-save Markdown section changes to user work branches.
- Generate `.docx` preview snapshots from Markdown and open them in OnlyOffice view mode.
- Route all edits through branch review before merge to `main`.
- Let reviewers tag approved `main` versions.
- Support organization, team, and user management with section-level permissions.
- Support same-document `.docx` import comparison as a section-level merge flow.
- Support Agent Provider and Agent configuration, with MVP Agent edits limited to section-level Markdown diffs.

Out of scope for MVP:

- `.pptx` and `.xlsx` support.
- Direct Office file editing.
- Paragraph-level or run-level permissions.
- Multi-user real-time editing of the same section without locks.
- Full Word style, tracked-change, and complex layout round trips.
- Paragraph-level import merge.
- Cross-section autonomous Agent execution.

## Architecture

The system uses three primary boundaries:

- **Next.js application**: document workbench, API routes or server actions, review UI, admin UI, OnlyOffice host page, Agent interaction panel.
- **PostgreSQL control plane**: organizations, teams, users, roles, section permissions, branch metadata, locks, review state, task state, Agent Providers, Agents, audit logs.
- **Git content plane**: Markdown sections, manifest files, assets, original `.docx` files, generated preview snapshots, and import comparison snapshots.

Background workers run all slow or risky operations:

- `.docx` import and inspection through `officecli`.
- Markdown-to-`.docx` preview generation.
- Git branch, commit, diff, merge, and tag operations.
- Agent request execution and diff normalization.
- Import comparison parsing and section matching.

Web requests create intent and tasks. They do not run long conversions or direct Git merge operations inline. Git is the source of truth for document content. PostgreSQL is the source of truth for identity, permissions, locks, workflow state, and auditability.

The MVP uses a PostgreSQL-backed job table for durable background work. A Redis-backed queue can replace it later if throughput demands it, but the first implementation keeps queue state in the same database as workflow metadata.

## Document Repository Model

Each document maps to one isolated Git content repository. This keeps branch, merge, tag, and permission-related operational boundaries clear for the MVP.

Recommended content layout:

```text
document.json
sections/
  0001-introduction.md
  0002-scope.md
assets/
  images/
snapshots/
  source.docx
  preview.docx
imports/
  <import-id>/
```

`document.json` is the document manifest. It records:

- Document ID and current schema version.
- Section order, stable section IDs, heading levels, and current filenames.
- Title path for each section.
- Source Word style mappings that survived import.
- Asset references.
- Preview snapshot metadata.
- Import source metadata.

Section IDs are generated during first import and remain stable. Filenames may change when titles change, but internal matching and merge behavior use section IDs first.

## Markdown Section Format

Sections use CommonMark with frontmatter and controlled HTML extensions.

Markdown represents:

- Headings.
- Paragraphs.
- Lists.
- Block quotes.
- Basic tables.
- Image references.
- Links.

Frontmatter and controlled HTML represent information that Markdown cannot express reliably:

- Stable section metadata.
- Imported Word style hints.
- Complex tables that do not fit Markdown tables.
- Comments or annotations that need structured attributes.
- Image metadata.

Example:

```markdown
---
sectionId: sec_01HZXK7Q5P7R9B2QG2T3M0F8AN
title: Introduction
level: 1
sourceStyle: Heading1
---

# Introduction

This section is edited as Markdown.

<table data-office-style="TableGrid">
  <tr><th>Item</th><th>Status</th></tr>
  <tr><td>Scope</td><td>Approved</td></tr>
</table>
```

The MVP optimizes for stable, reviewable structure rather than perfect Word fidelity.

## Git Workflow

`main` is the baseline branch for each document. Every user edit happens on a system-managed work branch created from the current `main`.

Branch example:

```text
user/<userId>/<documentId>/<timestamp>
```

PostgreSQL stores:

- Branch ID.
- Document ID.
- Owner user ID.
- Base commit.
- Current head commit.
- Branch status.
- Review request state.
- Merge result.

Users never operate Git directly. Workers perform Git operations through a controlled service layer.

## Auto-Save and Commit Strategy

Auto-save writes the current section Markdown to the user's work branch workspace after a debounce interval. It records save state in PostgreSQL so the UI can distinguish:

- Unsaved local edits.
- Save in progress.
- Saved to workspace.
- Checkpoint commit created.
- Preview pending.
- Preview current.
- Preview failed.

Git commits are created by background checkpoints rather than every keystroke. Checkpoints can be created:

- On a time window.
- When the user switches sections.
- When the user submits a review.
- Before merge or import-merge operations.

This preserves work without creating unreadable Git history.

## Section Locking

The MVP uses soft section locks. A user obtains a lock when entering edit mode for a section.

Lock fields:

- Section ID.
- Document ID.
- Branch ID.
- User ID.
- Acquired time.
- Expiration time.
- Last heartbeat time.
- Lock status.

Other users may view, comment, or request takeover, subject to permissions, but cannot edit the locked section. Locks expire if heartbeats stop. A reviewer or admin may force release when policy allows.

Different users can edit different sections of the same document at the same time.

## Review, Merge, and Tagging

Submitting for review creates a review request that includes:

- Base commit.
- Work branch head commit.
- Changed sections.
- Generated diff.
- Preview snapshot.
- Reviewer assignment.

The reviewer inspects section diffs and preview output. On approval, the worker attempts to merge the work branch into `main`.

Merge behavior:

- Changes to different sections can merge automatically.
- Changes to the same section require conflict review.
- Manifest ordering conflicts are resolved through a review UI when automatic resolution is unsafe.
- The worker never overwrites `main` silently.

After a successful merge, a reviewer can create a version tag:

```text
v2026.06.19-001
```

Tags are recorded in PostgreSQL with reviewer, timestamp, commit hash, and release notes.

## `.docx` Import

The import worker stores the original `.docx` as `snapshots/source.docx`, then uses `officecli` to extract structure and content. The deployment environment must install and verify `officecli`; the tool is an external dependency, not application code.

Import stages:

1. Store the uploaded `.docx`.
2. Inspect document outline and structural issues.
3. Extract text, tables, images, comments, and basic style information.
4. Split content by Word heading hierarchy.
5. Generate stable section IDs.
6. Write `document.json`, `sections/*.md`, and assets.
7. Create the initial `main` commit.
8. Build the first preview snapshot.

If heading structure cannot be detected, the importer creates a single fallback section and marks the document as needing manual sectioning.

## Preview and OnlyOffice

OnlyOffice is used as a read-only Office preview. It does not write content back to the document repository.

Preview stages:

1. Auto-save creates or updates a preview build task.
2. The worker reads the user's branch manifest and sections.
3. The worker generates a complete `.docx` preview snapshot.
4. The snapshot is stored under `snapshots/preview.docx` in the document Git repository.
5. PostgreSQL records a preview revision.
6. The OnlyOffice host page opens the snapshot in view mode.

OnlyOffice config requirements:

- Use `editorConfig.mode = "view"`.
- Use a document URL that points to the generated `.docx` snapshot.
- Use `document.key` derived from document ID, branch ID, and preview revision so cached previews cannot bleed across revisions.
- Do not use OnlyOffice editing callbacks as a write channel.

OnlyOffice is wrapped behind an `OfficePreviewProvider` interface. Future versions may add Collabora, PDF, or HTML preview providers without changing the Markdown editing model.

## Permissions

Identity uses three levels:

- Organization.
- Team.
- User.

Permissions can be granted to teams or users. MVP permission actions:

- `view`
- `comment`
- `edit`
- `review`
- `merge`
- `admin`

Permissions can be scoped to:

- Document.
- Branch.
- Section.

The section is the minimum authorization unit. If a user lacks `view` on a section, that section's Markdown, diffs, Agent context, and preview text must not be exposed.

Git repositories are not the permission boundary. All reads and worker tasks must enforce PostgreSQL permissions. Worker tasks run with a captured permission snapshot from the initiating user.

For users with restricted section access, the preview worker generates a filtered `.docx` snapshot where unauthorized sections are replaced with title-only access-restricted notices. The application must not provide the full preview document URL to users who cannot view every section.

## Agent Provider and Agent Management

Agent Provider configuration includes:

- Provider type.
- Base URL.
- Model name.
- Secret reference.
- Default parameters.
- Organization scope.
- Enabled status.

Agent configuration includes:

- Name.
- Purpose.
- System prompt.
- Allowed provider or provider group.
- Tool permissions.
- Default review policy.
- Organization scope.

MVP tool permission is limited to `section_markdown_patch`.

## Agent Editing Flow

Agents are controlled section editing assistants. They cannot modify `.docx` files and cannot write directly to Git.

Flow:

1. User selects text, a paragraph, or the current section in the Markdown editor.
2. User enters an instruction and may attach reference materials.
3. Server checks section permissions.
4. Server sends only authorized section content, selected text, relevant context, material summaries, and Agent configuration to the provider.
5. Agent returns a structured Markdown patch.
6. UI displays the patch in a review panel.
7. User accepts or rejects each proposed change.
8. Accepted changes update the current section Markdown.
9. Auto-save and preview generation proceed normally.

Agent audit records include request metadata, material references, generated diff, accepted blocks, rejected blocks, and provider errors. Raw secret values are never logged.

## Same-Document `.docx` Import Comparison

Importing another `.docx` into an existing working document is treated as a merge operation.

Flow:

1. User uploads a `.docx` while on a work branch.
2. Worker imports it into `imports/<importId>/` using the normal import pipeline.
3. Worker matches imported sections against current sections.
4. UI presents section-level comparison.
5. User accepts or rejects imported sections.
6. Accepted sections replace or add Markdown files in the work branch.
7. Manifest order and title hierarchy update.
8. Auto-save, preview, and audit logging run.

Matching order:

1. Stable section ID, when present.
2. Heading path.
3. Heading text similarity.
4. Relative order.

Comparison statuses:

- Unchanged.
- Added.
- Deleted.
- Modified.
- Unmatched.

MVP accepts or rejects whole sections only. It does not merge paragraph-level changes inside a section.

## User Interface

The primary screen is a document workbench, not a marketing page.

Recommended layout:

- Left: document outline, section status, locks, permission indicators.
- Center: Markdown editor.
- Right: tabs for OnlyOffice preview, Agent suggestions, section diff, comments/review, and import comparison.
- Header or footer: branch, save state, preview state, review state, and current user permissions.

Required visible states:

- Current branch and base status.
- Section lock owner and expiration.
- Auto-save state.
- Preview generation state.
- Review state.
- Permission restrictions.
- Agent proposal state.
- Merge conflict state.

OnlyOffice preview is labeled as a read-only snapshot. The UI must not imply that users can edit the Office preview directly.

Admin screens:

- Organizations.
- Teams.
- Users.
- Document permissions.
- Agent Providers.
- Agents.
- Task queue.
- Audit logs.

Visual direction: dense, calm, professional, and work-focused. Avoid decorative landing-page patterns. Prioritize scanability, clear diff colors, stable split panes, and predictable controls.

## Error Handling

Import errors:

- Preserve the original upload.
- Store structured error logs.
- Allow retry.
- Show whether the failure happened during upload, inspection, split, asset extraction, or commit.

Preview errors:

- Never block Markdown saves.
- Keep the last successful preview available.
- Show the failed preview revision and error reason.
- Allow manual retry.

Git errors:

- Keep branch state recoverable.
- Move conflicts into explicit conflict status.
- Never overwrite `main` without an approved merge path.

Agent errors:

- Preserve original Markdown.
- Discard failed proposals.
- Show provider timeout, permission, validation, or rate-limit failures separately.

OnlyOffice errors:

- Show preview unavailable state.
- Offer download of the generated `.docx` if available.
- Keep editor usable.

## Testing Strategy

Unit tests:

- Markdown frontmatter parsing.
- Manifest validation.
- Permission checks.
- Section lock lifecycle.
- Agent patch validation.
- Section matching for import comparison.

Integration tests:

- `.docx` import creates manifest, sections, assets, and initial `main`.
- Auto-save writes section Markdown and creates checkpoint commits.
- Preview task generates a branch-specific `.docx` snapshot and OnlyOffice config.
- Review merge detects same-section conflicts.
- Tag creation records Git tag and PostgreSQL metadata.
- Restricted users receive filtered preview snapshots.
- Agent cannot access or modify unauthorized sections.

End-to-end test:

```text
import docx -> edit section -> auto-save -> generate preview -> submit review -> merge to main -> create tag
```

## External References

- OfficeCLI skill and installation guidance: https://officecli.ai/SKILL.md
- OnlyOffice view mode: https://api.onlyoffice.com/docs/docs-api/get-started/how-it-works/viewing/
- OnlyOffice document URL and key configuration: https://api.onlyoffice.com/docs/docs-api/usage-api/config/document/
- OnlyOffice conversion API overview: https://api.onlyoffice.com/docs/docs-api/additional-api/conversion-api/

## Implementation Planning Notes

The next step is to create an implementation plan that builds the MVP in phases:

1. Repository scaffold and core data model.
2. Authentication and organization/team/user model.
3. Document import pipeline and Git content layout.
4. Markdown section editor with auto-save and locks.
5. Preview generation and OnlyOffice host page.
6. Review, merge, and tag workflow.
7. Section-level permissions and filtered previews.
8. Agent Provider, Agent configuration, and section diff flow.
9. Same-document import comparison.
10. End-to-end hardening and tests.
