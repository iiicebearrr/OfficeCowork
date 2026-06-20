# Non-AI Platform Modules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the non-AI OfficeCowork modules so documents, directories, users, teams, permissions, versioning, import comparison, and automation flows are usable against real PostgreSQL and Git-backed Markdown content.

**Architecture:** Keep Office editing constrained to Markdown sections in per-document Git repositories. Use Prisma/PostgreSQL for collaboration metadata and small service modules for document directory, user membership, permission grants, version workflow, and job orchestration. AI provider execution is out of scope for this round; Agent configuration may remain visible but must not be required for non-AI flows.

**Tech Stack:** Next.js App Router, Prisma/PostgreSQL in the project Docker container, simple-git, Playwright, Vitest.

---

### Task 1: Document Directory

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `src/lib/documents/folders.ts`
- Modify: `src/lib/documents/service.ts`
- Create: `app/api/document-folders/route.ts`
- Create: `app/api/documents/[documentId]/folder/route.ts`
- Modify: `components/documents/documents-client.tsx`
- Modify: `app/documents/page.tsx`
- Test: `tests/unit/documents/folders.test.ts`
- Test: `e2e/office-cowork.spec.ts`

- [ ] Add a `DocumentFolder` model and optional `Document.folderId`.
- [ ] Add service functions for creating folders, listing directory data, and moving documents.
- [ ] Add API routes for folder creation and document move.
- [ ] Replace the flat document page with a folder sidebar, folder creation, scoped document creation, and move controls.
- [ ] Verify with unit tests and Playwright.

### Task 2: Organization, Team, User, Membership Management

**Files:**
- Create: `src/lib/admin/org-service.ts`
- Modify: `app/admin/orgs/page.tsx`
- Test: `tests/unit/admin/org-service.test.ts`
- Test: `e2e/office-cowork.spec.ts`

- [ ] Add service functions for creating/updating organizations, teams, users, memberships, and removing memberships.
- [ ] Add real membership assignment/removal UI to `/admin/orgs`.
- [ ] Verify create, assign, and remove flows in Playwright.

### Task 3: Section Permission Management

**Files:**
- Modify: `src/lib/permissions/service.ts`
- Modify: `app/admin/documents/[documentId]/permissions/page.tsx`
- Test: `tests/unit/permissions/service.test.ts`
- Test: `e2e/office-cowork.spec.ts`

- [ ] Load document sections, users, teams, and grants.
- [ ] Create and revoke section/document/branch grants.
- [ ] Show exact Markdown-section scope identifiers.
- [ ] Verify permission evaluation and grant UI.

### Task 4: Version, Review, and Tag Workflow

**Files:**
- Modify: `src/lib/review/branch-workflow.ts`
- Modify: `components/workbench/review-panel.tsx`
- Create: `app/api/documents/[documentId]/tags/route.ts`
- Test: `tests/unit/review/routes.test.ts`
- Test: `e2e/office-cowork.spec.ts`

- [ ] Make review request, merge, and tag creation visible and executable.
- [ ] Ensure main remains the baseline branch and tags are reviewer-confirmed.
- [ ] Verify Git branch merge and tag records.

### Task 5: Import Compare and Task Automation

**Files:**
- Modify: `src/lib/import/docx-importer.ts`
- Modify: `src/lib/jobs/dev-handlers.ts`
- Modify: `app/admin/tasks/page.tsx`
- Test: `tests/unit/import/*.test.ts`
- Test: `tests/unit/jobs/*.test.ts`

- [ ] Show queued/running/succeeded/failed jobs from the database.
- [ ] Run import and compare jobs through the worker path using OfficeCLI when available.
- [ ] Keep failure states explicit when OfficeCLI or OnlyOffice are not configured.
