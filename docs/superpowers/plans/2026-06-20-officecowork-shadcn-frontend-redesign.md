# OfficeCowork Shadcn Frontend Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the early OfficeCowork demo shell with a real shadcn/Radix product UI for login, document management, document workbench, branch view, and task monitoring.

**Architecture:** Keep the existing Next.js App Router and backend services. Add shadcn source components, then build focused product components around server-loaded data and existing APIs. Authentication is cookie-based for UI sessions, with development fallback preserved for automated tests.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind v4, shadcn/ui Radix base, Prisma/Postgres, Vitest, Testing Library, Playwright.

---

## File Map

- `components.json`: shadcn project configuration.
- `components/ui/*`: shadcn-owned UI primitives.
- `app/globals.css`: Tailwind v4 tokens and shadcn theme variables.
- `src/lib/auth/session.ts`: cookie session helpers.
- `src/lib/auth/dev-session.ts`: authenticated user id resolution with test/dev fallback.
- `app/login/page.tsx`: login screen.
- `app/login/actions.ts`: sign-in and sign-out server actions.
- `components/app-shell.tsx`: authenticated product shell.
- `components/app-shell-nav.tsx`: navbar, language switcher, and profile menu.
- `app/page.tsx`: document manager homepage.
- `app/documents/page.tsx`: compatibility alias or redirect to `/`.
- `components/documents/document-manager.tsx`: full-width file tree and preview UI.
- `components/documents/document-create-dialog.tsx`: create document flow.
- `components/documents/folder-create-dialog.tsx`: create folder flow.
- `components/documents/resource-tree.tsx`: searchable draggable tree with context menu.
- `src/lib/documents/folders.ts`: keep directory loader and move/create helpers; add only missing shape fields.
- `src/lib/documents/branches.ts`: branch listing helper.
- `app/documents/[documentId]/workbench/page.tsx`: loads workbench and branch data.
- `components/workbench/workbench-shell.tsx`: workspace sidebar and mode switching.
- `components/workbench/document-workspace-view.tsx`: outline, Markdown editor, Office preview panes.
- `components/workbench/branch-workspace-view.tsx`: branch list and branch preview panes.
- `app/tasks/page.tsx`: task queue product route.
- `app/admin/tasks/page.tsx`: redirect or wrapper to preserve old URL.
- `src/lib/ui/i18n.ts`: Chinese and English product copy.
- `tests/unit/auth/session.test.ts`: session helper tests.
- `tests/unit/app-shell.test.tsx`: nav/profile/language shell tests.
- `tests/unit/documents/document-manager.test.tsx`: manager interaction tests.
- `tests/unit/workbench/workbench-shell.test.tsx`: workspace and branch mode tests.
- `tests/unit/documents/branches.test.ts`: branch loader tests.
- `e2e/office-cowork.spec.ts`: focused product E2E.

## Task 1: Initialize shadcn/Radix and Shared UI Foundation

**Files:**
- Create/modify: `components.json`
- Modify: `app/globals.css`
- Create: `components/ui/*`
- Modify: `package.json`, `pnpm-lock.yaml`

- [ ] **Step 1: Inspect shadcn context**

Run:

```bash
pnpm dlx shadcn@latest info --json
```

Expected: project is Next.js, Tailwind v4, alias `@`, no `components.json`.

- [ ] **Step 2: Initialize shadcn**

Run:

```bash
pnpm dlx shadcn@latest init --preset radix-nova --yes
```

Expected: `components.json` and shadcn CSS variables are added without replacing unrelated app code.

- [ ] **Step 3: Add required components**

Run:

```bash
pnpm dlx shadcn@latest docs button input label dialog dropdown-menu context-menu tabs sidebar resizable scroll-area tooltip avatar badge separator skeleton empty table select textarea sonner
pnpm dlx shadcn@latest add button input label dialog dropdown-menu context-menu tabs sidebar resizable scroll-area tooltip avatar badge separator skeleton empty table select textarea sonner
```

Expected: components are installed under the configured UI alias path.

- [ ] **Step 4: Review generated source**

Run:

```bash
rg "space-y-|dark:|bg-blue-|text-emerald-|w-4 h-4" components/ui app components src -n
pnpm typecheck
```

Expected: no shadcn rule violations in new authored usage; typecheck either passes or only exposes downstream tests that will be updated in later tasks.

## Task 2: Authentication and Product App Shell

**Files:**
- Create: `src/lib/auth/session.ts`
- Modify: `src/lib/auth/dev-session.ts`
- Create: `app/login/page.tsx`
- Create: `app/login/actions.ts`
- Modify: `components/app-shell.tsx`
- Modify: `components/app-shell-nav.tsx`
- Modify: `src/lib/ui/i18n.ts`
- Test: `tests/unit/auth/session.test.ts`
- Test: `tests/unit/app-shell.test.tsx`

- [ ] **Step 1: Write failing session tests**

Add tests that prove:

```ts
expect(await getDevUserId()).toBe("cookie-user");
expect(await getDevUserId()).toBe("header-user");
expect(await getDevUserId()).toBe("env-user");
```

The precedence is cookie, then `x-officecowork-user-id`, then `DEV_USER_ID`, then seeded fallback for local tests.

- [ ] **Step 2: Verify RED**

Run:

```bash
pnpm vitest run tests/unit/auth/session.test.ts
```

Expected: fails because `src/lib/auth/session.ts` does not exist and cookie priority is not implemented.

- [ ] **Step 3: Implement session helpers**

Implement:

- `OFFICECOWORK_SESSION_COOKIE`
- `getSessionUserId()`
- `setSessionUserId(userId: string)`
- `clearSessionUserId()`
- `requireAuthenticatedUser()`

Use `next/headers` cookies and Prisma user lookup. Keep test mocks isolated.

- [ ] **Step 4: Write failing AppShell tests**

Update `tests/unit/app-shell.test.tsx` to assert:

```ts
expect(screen.getByRole("link", { name: "文档" })).toHaveAttribute("href", "/");
expect(screen.getByRole("link", { name: "任务" })).toHaveAttribute("href", "/tasks");
expect(screen.queryByText("智能体")).not.toBeInTheDocument();
expect(screen.queryByText("审计")).not.toBeInTheDocument();
expect(screen.getByRole("button", { name: /li ming|李明|profile/i })).toBeInTheDocument();
```

- [ ] **Step 5: Implement shell and login**

Use shadcn `Button`, `DropdownMenu`, `Avatar`, `Badge`, `Separator`, `Input`, `Label`, and `Sonner`. The shell must render a sticky top navbar with logo, Documents, Tasks, language switch, and profile dropdown. Login must use a real server action and redirect to `/`.

- [ ] **Step 6: Verify GREEN**

Run:

```bash
pnpm vitest run tests/unit/auth/session.test.ts tests/unit/app-shell.test.tsx
pnpm typecheck
```

Expected: tests pass.

## Task 3: Document Manager Homepage

**Files:**
- Modify: `app/page.tsx`
- Modify: `app/documents/page.tsx`
- Create/replace: `components/documents/document-manager.tsx`
- Create: `components/documents/resource-tree.tsx`
- Create: `components/documents/document-create-dialog.tsx`
- Create: `components/documents/folder-create-dialog.tsx`
- Modify: `components/documents/documents-client.tsx` only as a compatibility wrapper or delete if unused.
- Modify: `src/lib/ui/i18n.ts`
- Test: `tests/unit/documents/document-manager.test.tsx`

- [ ] **Step 1: Write failing document manager tests**

Cover real behavior:

- Renders file tree and preview.
- Filters documents and folders with search.
- Opens context menu on a folder and triggers create document in that folder.
- Drag/drop calls the existing folder/document move endpoint.
- Selecting a document shows branch, word count, section count, and update time.

- [ ] **Step 2: Verify RED**

Run:

```bash
pnpm vitest run tests/unit/documents/document-manager.test.tsx
```

Expected: fails because `DocumentManager` is not implemented.

- [ ] **Step 3: Implement resource tree**

Use shadcn `ContextMenu`, `Dialog`, `Button`, `Input`, `ScrollArea`, `Empty`, `Badge`, and `Tooltip`. Use real fetch calls to:

- `POST /api/document-folders`
- `PATCH /api/document-folders/[folderId]`
- `POST /api/documents`
- `PATCH /api/documents/[documentId]/folder`

- [ ] **Step 4: Replace home page**

`app/page.tsx` must load authenticated user and document directory server-side, then render `AppShell` and `DocumentManager`. `app/documents/page.tsx` should redirect to `/` while preserving `lang`.

- [ ] **Step 5: Verify GREEN**

Run:

```bash
pnpm vitest run tests/unit/documents/document-manager.test.tsx tests/unit/documents/folders.test.ts
pnpm typecheck
```

Expected: tests pass.

## Task 4: Document Workbench and Branch View

**Files:**
- Modify: `app/documents/[documentId]/workbench/page.tsx`
- Modify: `components/workbench/workbench-shell.tsx`
- Create: `components/workbench/document-workspace-view.tsx`
- Create: `components/workbench/branch-workspace-view.tsx`
- Modify: `components/workbench/document-outline.tsx`
- Modify: `components/workbench/markdown-editor.tsx`
- Modify: `components/workbench/office-preview.tsx`
- Modify: `components/workbench/status-bar.tsx`
- Modify: `src/lib/documents/branches.ts`
- Test: `tests/unit/workbench/workbench-shell.test.tsx`
- Test: `tests/unit/documents/branches.test.ts`

- [ ] **Step 1: Write failing branch loader tests**

Assert `listDocumentBranches(documentId)` returns ordered branch rows with id, name, owner, status, head commit, base commit, createdAt, and updatedAt.

- [ ] **Step 2: Write failing workbench tests**

Update tests to assert:

- `当前工作文档` sidebar mode is selected by default.
- Outline, Markdown editor, and Office preview render in three panes.
- No primary `Agent`, `Review`, or `Import Compare` panels are visible.
- Clicking `分支` shows branch list and branch preview.
- Autosave still posts branch id, section id, and Markdown to `/api/documents/[documentId]/autosave`.

- [ ] **Step 3: Verify RED**

Run:

```bash
pnpm vitest run tests/unit/documents/branches.test.ts tests/unit/workbench/workbench-shell.test.tsx
```

Expected: fails because branch loader and new shell modes are missing.

- [ ] **Step 4: Implement branch loader**

Add `listDocumentBranches` in `src/lib/documents/branches.ts` using Prisma, scoped to document id, sorted by current/active status and updated time.

- [ ] **Step 5: Implement workspace shell**

Use shadcn `Sidebar`, `Tabs` or accessible buttons for sidebar modes, `Resizable`, `ScrollArea`, `Badge`, `Tooltip`, and `Separator`. Keep existing lock and autosave client behavior. Move old agent/review/import UI out of the primary shell rather than deleting backend APIs.

- [ ] **Step 6: Verify GREEN**

Run:

```bash
pnpm vitest run tests/unit/documents/branches.test.ts tests/unit/workbench/workbench-shell.test.tsx
pnpm typecheck
```

Expected: tests pass.

## Task 5: Task Queue Product Route

**Files:**
- Create: `app/tasks/page.tsx`
- Modify: `app/admin/tasks/page.tsx`
- Modify: `src/lib/ui/i18n.ts`
- Test: existing job tests and a page-level smoke test if needed.

- [ ] **Step 1: Write failing route test or E2E assertion**

Assert `/tasks` shows task queue rows and `/admin/tasks` remains reachable through redirect or wrapper.

- [ ] **Step 2: Implement route**

Use shadcn `Table`, `Badge`, `Button`, `Empty`, and `Skeleton` where appropriate. Render real job data using the existing job queue service.

- [ ] **Step 3: Verify GREEN**

Run:

```bash
pnpm vitest run tests/unit/jobs/queue.test.ts tests/unit/jobs/run-route.test.ts
pnpm typecheck
```

Expected: tests pass.

## Task 6: E2E, Build, and Visual Verification

**Files:**
- Modify: `e2e/office-cowork.spec.ts`
- Modify: `playwright.config.ts` only if a route/login setup requires it.

- [ ] **Step 1: Rewrite focused E2E**

The single serial product flow should:

1. Go to `/login`.
2. Sign in as the seeded user.
3. Land on `/`.
4. Create a root folder.
5. Create a document under that folder.
6. Open the workbench.
7. Edit Markdown and commit/autosave.
8. Switch to branch view.
9. Open `/tasks` and verify real preview/checkpoint job rows.

- [ ] **Step 2: Verify local Postgres container is used**

Run:

```bash
printf '%s\n' "$DATABASE_URL"
docker compose ps
pnpm db:generate
pnpm db:push
pnpm db:seed
```

Expected: database URL points to the container port, not host Postgres.

- [ ] **Step 3: Full verification**

Run:

```bash
pnpm typecheck
pnpm test
pnpm exec playwright test e2e/office-cowork.spec.ts
pnpm build
```

Expected: all commands pass.

- [ ] **Step 4: Browser smoke**

Run the app locally and capture desktop and mobile screenshots of:

- `/login`
- `/`
- `/documents/[documentId]/workbench`
- `/tasks`

Expected: no console errors, no 503, no broken route, no unused side gutters, and all controls are clickable with visible feedback.
