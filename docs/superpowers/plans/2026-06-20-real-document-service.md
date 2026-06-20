# Real Document Service Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the demo-only workbench with a real local document service where users create documents, edit real Markdown sections, and persist changes through the project-owned PostgreSQL container and Git workspace.

**Architecture:** The UI will use database-backed documents and branches. Workbench props come from a server-side loader that reads branch-specific Markdown from the document Git repository. The client sends the database branch id to APIs; write/preview services resolve that branch id to the Git branch name before checkout.

**Tech Stack:** Next.js App Router, React client components, Prisma/PostgreSQL, simple-git, Vitest, Playwright.

---

### Task 1: Document Workspace Domain

**Files:**
- Create: `src/lib/documents/markdown-sections.ts`
- Create: `src/lib/documents/service.ts`
- Test: `tests/unit/documents/document-service.test.ts`

- [ ] Write failing tests for splitting Markdown into section drafts, creating a document workspace, and loading branch Markdown.
- [ ] Implement Markdown section parsing with ATX headings and a fallback first section.
- [ ] Implement `createDocumentFromMarkdown`, creating `Document`, `Branch`, `Section`, `document.json`, section Markdown files, and a draft Git branch.
- [ ] Implement `loadDocumentWorkbench`, returning title, selected editable branch, sections, and Markdown content.
- [ ] Verify with `pnpm vitest run tests/unit/documents/document-service.test.ts`.

### Task 2: Branch Id Resolution

**Files:**
- Modify: `src/lib/content/autosave.ts`
- Modify: `src/lib/jobs/dev-handlers.ts`
- Test: `tests/unit/review/routes.test.ts`
- Test: `tests/unit/jobs/dev-handlers.test.ts`

- [ ] Add failing tests proving autosave accepts a database branch id and checks out the branch name.
- [ ] Resolve branch ids/names through Prisma before Git checkout.
- [ ] Return database branch id from autosave and use branch-name resolution for preview source loading.
- [ ] Verify existing review and job tests still pass.

### Task 3: Real Documents UI and API

**Files:**
- Create: `app/api/documents/route.ts`
- Create: `components/documents/documents-client.tsx`
- Modify: `app/documents/page.tsx`
- Modify: `app/page.tsx`
- Test: `tests/unit/documents/documents-route.test.ts`

- [ ] Add failing route tests for creating a real document and validating title/content.
- [ ] Implement `POST /api/documents`.
- [ ] Render `/documents` from live database rows and provide a create-document form.
- [ ] Remove all demo links and demo copy from home/documents pages.

### Task 4: Data-Driven Workbench

**Files:**
- Modify: `app/documents/[documentId]/workbench/page.tsx`
- Modify: `components/workbench/workbench-shell.tsx`
- Modify: `components/workbench/document-outline.tsx`
- Modify: `components/workbench/markdown-editor.tsx`
- Modify: `components/workbench/status-bar.tsx`
- Test: `tests/unit/workbench/workbench-shell.test.tsx`

- [ ] Add failing component tests that render with real branch/section props and switch sections.
- [ ] Load workbench data server-side and return 404 for missing documents.
- [ ] Make outline sections clickable and update the selected section/editor state.
- [ ] Ensure lock, autosave, agent, review, and import calls use the selected real branch/section ids.

### Task 5: Remove Demo Seed and Verify Real Flow

**Files:**
- Modify: `prisma/seed.ts`
- Modify: `README.md`
- Modify: `e2e/office-cowork.spec.ts`

- [ ] Remove demo document creation from seed; keep only organization and dev user.
- [ ] Update README to describe creating a real document through `/documents`.
- [ ] Update E2E to create a document through the UI, open workbench, edit Markdown, and save.
- [ ] Run `pnpm db:seed && pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`.
- [ ] Restart the local service and verify `POST /api/documents`, `/documents`, workbench lock, and autosave all return 200 for a newly created document.
