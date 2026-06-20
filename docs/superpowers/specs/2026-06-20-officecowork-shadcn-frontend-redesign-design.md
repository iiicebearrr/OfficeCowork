# OfficeCowork Shadcn Frontend Redesign Design

## Goal

Rebuild the OfficeCowork frontend as a real, usable product shell on `shadcn/ui`, Radix primitives, and Tailwind v4. The first production target is a focused office collaboration workflow: authenticate, browse documents with a file-explorer resource tree, open a document workspace, edit Markdown sections with autosave, preview Office output, inspect branches, and view task execution.

## Non-Goals

- Do not ship a marketing-style landing page.
- Do not keep the early demo dashboard as the primary experience.
- Do not edit Office files directly from the UI. All content edits remain Markdown section edits.
- Do not delete the existing agent, review, import, permissions, and admin services. They stay available for later product surfaces, but they are not part of the first rewritten app shell.
- Do not use the host machine Postgres for verification. Local testing uses the existing independent Postgres container connection.

## Design System Choice

Use `shadcn/ui` with Radix base and Tailwind v4.

- `shadcn/ui` components are copied into the project and treated as owned source code.
- Radix primitives supply accessible behavior for menus, dialogs, tabs, context menus, resizable panes, and sidebars.
- Tailwind uses semantic tokens from the shadcn theme, not raw one-off color utility overrides.
- The visual direction is restrained enterprise software: dense, full-width, low-friction, strong click feedback, no decorative hero, no centered demo cards, no large unused side gutters.
- Default locale is Chinese. English is available through the language switcher and `?lang=en`.

## Application Routes

### `/login`

Purpose: basic authentication entry point.

Behavior:

- Shows OfficeCowork logo, product name, and a compact sign-in form.
- Lets a user sign in with an existing seeded user email or user id.
- Sets an HTTP-only session cookie for subsequent pages and APIs.
- Redirects authenticated users to `/`.
- Shows field-level validation and server errors without page reload confusion.

### `/`

Purpose: document manager homepage.

Behavior:

- Replaces the current marketing home page.
- Uses the authenticated app shell with top navbar.
- Left pane is a resource tree for folders and documents.
- Right pane is document or folder preview.
- No outer max-width that creates blank side gutters.
- `/documents` remains available as a compatibility redirect or alias to `/`.

### `/documents/[documentId]`

Purpose: document workspace.

Behavior:

- Uses a far-left vertical workspace sidebar.
- Sidebar item `当前工作文档` shows the three-column editing layout:
  - Outline column
  - Markdown section editor column
  - Office preview column
- Sidebar item `分支` shows branch management:
  - Left branch list
  - Right preview/details panel
- Old early-demo agent panel, review panel, and import compare panel are removed from the primary document workspace UI.
- Existing autosave, lock, preview, and branch-backed document services remain wired.

### `/tasks`

Purpose: task queue monitor.

Behavior:

- Shows real jobs from the existing job service.
- Uses the same authenticated app shell.
- `/admin/tasks` can redirect to `/tasks` or continue to render the same task view for backward compatibility.

## App Shell

Top navbar:

- Logo mark and product name: `OfficeCowork`.
- Primary menu: `文档`, `任务`.
- Language switcher: `中文`, `EN`.
- User profile dropdown with current user name/email and sign out.

Layout:

- Full viewport width with no centered content wrapper on core product screens.
- Header is sticky, compact, and action-oriented.
- All button clicks have visible hover, active, focus, disabled, pending, and toast feedback.
- Use shadcn `Button`, `DropdownMenu`, `Avatar`, `Badge`, `Tooltip`, `Separator`, and `Sonner`.

## Document Manager

Resource tree:

- Supports folders and documents in one tree.
- Search filters folders and documents while preserving visible parent context.
- Right-click on root, folder, or document opens a context menu.
- Context menu actions:
  - Create folder at current location
  - Create document at current location
  - Open document when the target is a document
- Toolbar actions:
  - Add root folder
  - Add root document
  - Search
- Folder and document creation uses real existing APIs and persists to Postgres.
- Dragging folders and documents changes parent and order through real move APIs.
- Empty states use shadcn `Empty`, not custom placeholder cards.

Preview pane:

- Selecting a document shows title, branch, word count, section count, update time, and open action.
- Selecting a folder shows folder path and child counts.
- When nothing is selected, the preview tells the user to select or create an item.
- Preview data comes from the real document directory loader, not local demo state.

## Document Workspace

Current working document view:

- Use shadcn `Resizable` for the outline, editor, and preview panes.
- Outline lists Markdown sections and selected section state.
- Editor writes only Markdown section content and keeps existing autosave behavior.
- Office preview keeps the existing OnlyOffice or snapshot preview plumbing.
- Status bar remains visible for save, lock, and preview state.

Branch view:

- Left pane lists all branches for the document, including name, owner, status, head commit, and update time.
- Right pane shows selected branch metadata and a preview of section titles or current branch snapshot state.
- Current branch is clearly marked.
- No merge or tag action is introduced unless the existing service can execute it through a tested path in this phase.

## Authentication

Session model:

- Add a signed or server-only HTTP-only cookie that stores the selected user id for local MVP authentication.
- Keep development header or `DEV_USER_ID` fallback only for automated tests and server-side service compatibility.
- Pages requiring product access redirect to `/login` when no authenticated user exists.
- Sign out clears the cookie and returns to `/login`.

## Internationalization

- Default locale is `zh-CN`.
- Language switcher preserves the current route and changes the `lang` query parameter.
- All new visible product text lives in the existing UI dictionary.
- English strings are complete for all new surfaces.

## Testing Strategy

Use test-first implementation for behavior changes.

Unit and component tests:

- Authentication session cookie priority and sign-out behavior.
- App shell navbar only exposes Documents, Tasks, language, and profile in the primary shell.
- Document manager renders file tree, filters search, creates folder/document through real request boundaries, and opens selected documents.
- Workbench renders sidebar modes and removes old Agent/demo panels from the primary UI.
- Branch view renders real branch data and switches selected branch.
- Task route renders real job rows.

E2E tests:

- Sign in with seeded user.
- Create folder from resource tree context flow.
- Create document under folder.
- Open document workspace.
- Edit a Markdown section and observe autosave feedback.
- Switch to branch view.
- Open task queue.

Verification:

- `pnpm db:generate`
- `pnpm db:push`
- `pnpm typecheck`
- `pnpm test`
- `pnpm exec playwright test e2e/office-cowork.spec.ts`
- `pnpm build`

## Rollout Notes

- Initialize shadcn with Radix base and install only the needed components.
- Keep existing backend services intact.
- Prefer route aliases and redirects over deleting older routes during this rewrite, so tests can move incrementally without breaking existing service code.
- The branch remains `codex/office-cowork-mvp`; no implementation happens on `main`.

## Self-Review

- No placeholder requirements remain.
- The design maps each user-requested first-version function to a route and tested behavior.
- The UI plan avoids the previous demo page, side gutters, and weak click feedback issues.
- The design keeps editing constrained to Markdown sections and preserves OnlyOffice preview as the preview layer.
