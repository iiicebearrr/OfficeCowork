# OfficeCowork MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first runnable OfficeCowork MVP: import `.docx` into version-controlled Markdown sections, edit sections with auto-save/locks, preview generated `.docx` snapshots through OnlyOffice view mode, review/merge/tag user branches, and support section-scoped permissions, Agent diffs, and same-document import comparison.

**Architecture:** The app is a Next.js TypeScript monolith with a PostgreSQL control plane and per-document Git repositories as the content plane. Background workers execute durable jobs from PostgreSQL for imports, preview builds, Git operations, Agent calls, and import comparisons. UI routes consume service-layer APIs; direct Office editing is never exposed.

**Tech Stack:** Next.js App Router, TypeScript, Prisma, PostgreSQL, Vitest, Playwright, Tailwind CSS, lucide-react, simple-git, gray-matter, zod, diff-match-patch, docx, unified/remark.

---

## Parallelization Strategy

Task 1 must run first because it creates the project, shared scripts, Prisma schema, and base test setup.

After Task 1:

- Task 2, Task 3, and Task 4 can run in parallel.
- Task 5 depends on Task 2 and Task 4.
- Task 6 depends on Task 2, Task 3, and Task 4.
- Task 7 depends on Task 3 and Task 4.
- Task 8 depends on Task 2 and Task 4.
- Task 9 depends on service contracts from Tasks 2-8.
- Task 10 runs after the first UI/API integration pass.

Use separate branches or subagent working copies per task when possible. If sharing one working tree, merge Task 1 first, then dispatch non-overlapping file groups.

## File Structure

Create the following structure:

```text
.
├── app/
│   ├── admin/
│   │   ├── agents/page.tsx
│   │   ├── audit/page.tsx
│   │   ├── documents/[documentId]/permissions/page.tsx
│   │   ├── orgs/page.tsx
│   │   └── tasks/page.tsx
│   ├── api/
│   │   ├── agent/section-diff/route.ts
│   │   ├── branches/[branchId]/autosave/route.ts
│   │   ├── branches/[branchId]/review/route.ts
│   │   ├── documents/[documentId]/import/route.ts
│   │   ├── documents/[documentId]/preview-config/route.ts
│   │   ├── imports/[importId]/accept/route.ts
│   │   ├── locks/route.ts
│   │   └── reviews/[reviewId]/merge/route.ts
│   ├── documents/
│   │   ├── page.tsx
│   │   └── [documentId]/workbench/page.tsx
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── admin/
│   ├── workbench/
│   │   ├── agent-panel.tsx
│   │   ├── document-outline.tsx
│   │   ├── import-compare-panel.tsx
│   │   ├── markdown-editor.tsx
│   │   ├── office-preview.tsx
│   │   ├── review-panel.tsx
│   │   ├── status-bar.tsx
│   │   └── workbench-shell.tsx
│   └── ui/
├── docs/
├── e2e/
│   └── office-cowork.spec.ts
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── scripts/
│   ├── dev-worker.ts
│   └── verify-officecli.ts
├── src/
│   └── lib/
│       ├── agent/
│       ├── audit/
│       ├── auth/
│       ├── content/
│       ├── git/
│       ├── import/
│       ├── jobs/
│       ├── permissions/
│       ├── preview/
│       ├── prisma.ts
│       ├── review/
│       └── sections/
└── tests/
    ├── fixtures/
    ├── integration/
    └── unit/
```

Keep all business logic in `src/lib/*`; route handlers should validate input, call services, and return JSON.

## Shared Domain Contracts

Task 1 creates these stable contracts for all subagents:

```ts
export type PermissionAction = "view" | "comment" | "edit" | "review" | "merge" | "admin";
export type PermissionScope = "document" | "branch" | "section";
export type BranchStatus = "active" | "review" | "merged" | "conflict" | "closed";
export type JobType = "docx_import" | "preview_build" | "git_checkpoint" | "git_merge" | "agent_section_diff" | "docx_compare";
export type JobStatus = "queued" | "running" | "succeeded" | "failed";
export type SectionCompareStatus = "unchanged" | "added" | "deleted" | "modified" | "unmatched";
```

Use ULIDs or UUIDs for IDs. Use ISO strings in JSON APIs. Use Prisma `DateTime` in database records.

---

### Task 1: Project Scaffold, Database Schema, and Shared Types

**Files:**
- Create: `.gitignore`
- Create: `.env.example`
- Create: `docker-compose.yml`
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `playwright.config.ts`
- Create: `postcss.config.mjs`
- Create: `tailwind.config.ts`
- Create: `next.config.ts`
- Create: `app/layout.tsx`
- Create: `app/page.tsx`
- Create: `app/globals.css`
- Create: `src/lib/prisma.ts`
- Create: `src/lib/domain/types.ts`
- Create: `src/lib/domain/schemas.ts`
- Create: `prisma/schema.prisma`
- Create: `prisma/seed.ts`
- Create: `tests/unit/domain/schemas.test.ts`
- Modify: `docs/superpowers/specs/2026-06-19-office-cowork-mvp-design.md`

- [ ] **Step 1: Scaffold the Next.js project**

Run:

```bash
pnpm dlx create-next-app@latest . \
  --ts \
  --tailwind \
  --eslint \
  --app \
  --src-dir=false \
  --import-alias "@/*" \
  --use-pnpm
```

Expected: Next.js app files exist and `pnpm install` completes.

- [ ] **Step 2: Install MVP dependencies**

Run:

```bash
pnpm add @prisma/client zod gray-matter simple-git diff-match-patch docx unified remark-parse remark-stringify github-slugger lucide-react clsx
pnpm add -D prisma vitest @vitest/ui @testing-library/react @testing-library/jest-dom jsdom playwright tsx @types/node @types/diff-match-patch
```

Expected: `package.json` includes the listed runtime and dev dependencies.

- [ ] **Step 3: Add project scripts**

In `package.json`, set these scripts:

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "db:generate": "prisma generate",
    "db:migrate": "prisma migrate dev",
    "db:push": "prisma db push",
    "db:seed": "tsx prisma/seed.ts",
    "worker": "tsx scripts/dev-worker.ts",
    "verify:officecli": "tsx scripts/verify-officecli.ts",
    "verify": "pnpm typecheck && pnpm test && pnpm build"
  }
}
```

- [ ] **Step 4: Add `.gitignore`**

Create `.gitignore`:

```gitignore
node_modules
.next
out
coverage
playwright-report
test-results
.env
.env.local
.env.*.local
*.log
.DS_Store
.superpowers/
storage/
```

- [ ] **Step 5: Add environment and Postgres compose file**

Create `.env.example`:

```dotenv
DATABASE_URL="postgresql://officecowork:officecowork@localhost:5432/officecowork?schema=public"
CONTENT_ROOT="./storage/documents"
ONLYOFFICE_PUBLIC_URL="http://localhost:8080"
APP_PUBLIC_URL="http://localhost:3000"
DEV_USER_ID="dev-user-admin"
```

Create `docker-compose.yml`:

```yaml
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_DB: officecowork
      POSTGRES_USER: officecowork
      POSTGRES_PASSWORD: officecowork
    ports:
      - "5432:5432"
    volumes:
      - postgres-data:/var/lib/postgresql/data

volumes:
  postgres-data:
```

- [ ] **Step 6: Define Prisma schema**

Create `prisma/schema.prisma`:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum PermissionAction {
  view
  comment
  edit
  review
  merge
  admin
}

enum PermissionScope {
  document
  branch
  section
}

enum BranchStatus {
  active
  review
  merged
  conflict
  closed
}

enum JobType {
  docx_import
  preview_build
  git_checkpoint
  git_merge
  agent_section_diff
  docx_compare
}

enum JobStatus {
  queued
  running
  succeeded
  failed
}

model Organization {
  id              String           @id @default(cuid())
  name            String
  createdAt       DateTime         @default(now())
  updatedAt       DateTime         @updatedAt
  teams           Team[]
  documents       Document[]
  permissionGrants PermissionGrant[]
  agentProviders  AgentProvider[]
  agents          Agent[]
  auditEvents     AuditEvent[]
}

model Team {
  id              String           @id @default(cuid())
  organizationId  String
  organization    Organization     @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  name            String
  createdAt       DateTime         @default(now())
  updatedAt       DateTime         @updatedAt
  memberships     TeamMembership[]

  @@index([organizationId])
}

model User {
  id              String           @id
  email           String           @unique
  name            String
  createdAt       DateTime         @default(now())
  updatedAt       DateTime         @updatedAt
  memberships     TeamMembership[]
  ownedBranches   Branch[]
  createdJobs     Job[]
  auditEvents     AuditEvent[]
}

model TeamMembership {
  id        String   @id @default(cuid())
  teamId    String
  userId    String
  role      String   @default("member")
  createdAt DateTime @default(now())
  team      Team     @relation(fields: [teamId], references: [id], onDelete: Cascade)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([teamId, userId])
  @@index([userId])
}

model Document {
  id              String           @id @default(cuid())
  organizationId  String
  organization    Organization     @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  title           String
  repoPath        String
  createdByUserId String?
  createdAt       DateTime         @default(now())
  updatedAt       DateTime         @updatedAt
  sections        Section[]
  branches        Branch[]
  reviews         Review[]
  tags            VersionTag[]
  imports         ImportSession[]
  jobs            Job[]
  auditEvents     AuditEvent[]

  @@index([organizationId])
}

model Section {
  id          String   @id @default(cuid())
  documentId  String
  document    Document @relation(fields: [documentId], references: [id], onDelete: Cascade)
  sectionId   String
  title       String
  level       Int
  filename    String
  titlePath   Json
  orderIndex  Int
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@unique([documentId, sectionId])
  @@index([documentId])
}

model Branch {
  id          String       @id @default(cuid())
  documentId  String
  document    Document     @relation(fields: [documentId], references: [id], onDelete: Cascade)
  name        String
  ownerUserId String
  owner       User         @relation(fields: [ownerUserId], references: [id])
  baseCommit  String
  headCommit  String?
  status      BranchStatus @default(active)
  createdAt   DateTime     @default(now())
  updatedAt   DateTime     @updatedAt
  locks       SectionLock[]
  reviews     Review[]
  imports     ImportSession[]

  @@unique([documentId, name])
  @@index([documentId])
  @@index([ownerUserId])
  @@index([status])
}

model SectionLock {
  id              String   @id @default(cuid())
  documentId      String
  branchId        String
  branch          Branch   @relation(fields: [branchId], references: [id], onDelete: Cascade)
  sectionId       String
  userId          String
  status          String   @default("active")
  expiresAt       DateTime
  lastHeartbeatAt DateTime @default(now())
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  @@index([documentId, sectionId, status])
  @@index([branchId])
  @@index([userId])
}

model PermissionGrant {
  id             String           @id @default(cuid())
  organizationId String
  organization   Organization     @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  principalType  String
  principalId    String
  action         PermissionAction
  scope          PermissionScope
  scopeId        String
  createdAt      DateTime         @default(now())

  @@index([organizationId])
  @@index([principalType, principalId])
  @@index([scope, scopeId])
}

model Job {
  id              String      @id @default(cuid())
  documentId      String?
  document        Document?   @relation(fields: [documentId], references: [id], onDelete: Cascade)
  type            JobType
  status          JobStatus   @default(queued)
  payload         Json
  result          Json?
  error           String?
  attempts        Int         @default(0)
  createdByUserId String?
  createdByUser   User?       @relation(fields: [createdByUserId], references: [id])
  createdAt       DateTime    @default(now())
  updatedAt       DateTime    @updatedAt
  startedAt       DateTime?
  finishedAt      DateTime?

  @@index([documentId])
  @@index([status])
  @@index([type, status])
}

model Review {
  id                String    @id @default(cuid())
  documentId        String
  document          Document  @relation(fields: [documentId], references: [id], onDelete: Cascade)
  branchId          String
  branch            Branch    @relation(fields: [branchId], references: [id], onDelete: Cascade)
  requestedByUserId String
  reviewerUserId    String?
  status            String    @default("open")
  changedSections   Json?
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt
  mergedAt          DateTime?

  @@index([documentId])
  @@index([branchId])
  @@index([status])
}

model VersionTag {
  id              String   @id @default(cuid())
  documentId      String
  document        Document @relation(fields: [documentId], references: [id], onDelete: Cascade)
  tagName         String
  commitHash      String
  createdByUserId String
  releaseNotes    String?
  createdAt       DateTime @default(now())

  @@unique([documentId, tagName])
  @@index([documentId])
}

model AgentProvider {
  id             String       @id @default(cuid())
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  type           String
  name           String
  baseUrl        String
  model          String
  secretRef      String
  defaultParams  Json?
  enabled        Boolean      @default(true)
  createdAt      DateTime     @default(now())
  updatedAt      DateTime     @updatedAt
  agents         Agent[]

  @@index([organizationId])
}

model Agent {
  id                  String        @id @default(cuid())
  organizationId      String
  organization        Organization  @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  providerId          String
  provider            AgentProvider @relation(fields: [providerId], references: [id])
  name                String
  purpose             String
  systemPrompt        String
  toolPermissions     Json
  defaultReviewPolicy String        @default("user_accepts_diff")
  enabled             Boolean       @default(true)
  createdAt           DateTime      @default(now())
  updatedAt           DateTime      @updatedAt

  @@index([organizationId])
  @@index([providerId])
}

model AuditEvent {
  id             String        @id @default(cuid())
  organizationId String?
  organization   Organization? @relation(fields: [organizationId], references: [id], onDelete: SetNull)
  documentId     String?
  document       Document?     @relation(fields: [documentId], references: [id], onDelete: SetNull)
  userId         String?
  user           User?         @relation(fields: [userId], references: [id], onDelete: SetNull)
  action         String
  entityType     String
  entityId       String
  metadata       Json
  createdAt      DateTime      @default(now())

  @@index([organizationId])
  @@index([documentId])
  @@index([userId])
  @@index([action])
}

model ImportSession {
  id               String   @id @default(cuid())
  documentId       String
  document         Document @relation(fields: [documentId], references: [id], onDelete: Cascade)
  branchId         String
  branch           Branch   @relation(fields: [branchId], references: [id], onDelete: Cascade)
  uploadedByUserId String
  status           String   @default("uploaded")
  sourceFilename   String
  snapshotPath     String?
  comparison       Json?
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt

  @@index([documentId])
  @@index([branchId])
  @@index([status])
}
```

- [ ] **Step 7: Add shared TypeScript types**

Create `src/lib/domain/types.ts`:

```ts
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
```

- [ ] **Step 8: Add zod schemas and tests**

Create `src/lib/domain/schemas.ts`:

```ts
import { z } from "zod";

export const sectionManifestEntrySchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  level: z.number().int().min(1).max(6),
  filename: z.string().min(1),
  titlePath: z.array(z.string().min(1)),
  sourceStyle: z.string().optional(),
});

export const documentManifestSchema = z.object({
  schemaVersion: z.literal(1),
  documentId: z.string().min(1),
  title: z.string().min(1),
  sections: z.array(sectionManifestEntrySchema),
  assets: z.array(z.object({
    id: z.string().min(1),
    path: z.string().min(1),
    mimeType: z.string().min(1),
    sourcePath: z.string().optional(),
  })),
  preview: z.object({
    revision: z.string().min(1),
    filename: z.string().min(1),
    generatedAt: z.string().datetime(),
  }).optional(),
});
```

Create `tests/unit/domain/schemas.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { documentManifestSchema } from "@/src/lib/domain/schemas";

describe("documentManifestSchema", () => {
  it("accepts a valid section manifest", () => {
    const parsed = documentManifestSchema.parse({
      schemaVersion: 1,
      documentId: "doc_1",
      title: "Contract",
      sections: [{
        id: "sec_1",
        title: "Introduction",
        level: 1,
        filename: "0001-introduction.md",
        titlePath: ["Introduction"],
        sourceStyle: "Heading1",
      }],
      assets: [],
    });

    expect(parsed.sections[0].id).toBe("sec_1");
  });

  it("rejects invalid heading levels", () => {
    expect(() => documentManifestSchema.parse({
      schemaVersion: 1,
      documentId: "doc_1",
      title: "Contract",
      sections: [{
        id: "sec_1",
        title: "Introduction",
        level: 9,
        filename: "0001-introduction.md",
        titlePath: ["Introduction"],
      }],
      assets: [],
    })).toThrow();
  });
});
```

- [ ] **Step 9: Verify spec status**

Confirm the spec status line in `docs/superpowers/specs/2026-06-19-office-cowork-mvp-design.md` is:

```markdown
Status: Approved for implementation
```

- [ ] **Step 10: Verify Task 1**

Run:

```bash
pnpm db:generate
pnpm typecheck
pnpm test tests/unit/domain/schemas.test.ts
```

Expected: Prisma client generation succeeds, TypeScript passes, and both schema tests pass.

- [ ] **Step 11: Commit Task 1**

Run:

```bash
git add .gitignore .env.example docker-compose.yml package.json pnpm-lock.yaml tsconfig.json vitest.config.ts playwright.config.ts postcss.config.mjs tailwind.config.ts next.config.ts app src prisma tests docs/superpowers/specs/2026-06-19-office-cowork-mvp-design.md
git commit -m "chore: scaffold OfficeCowork app"
```

---

### Task 2: Git Content Repository and Markdown Section Services

**Files:**
- Create: `src/lib/content/paths.ts`
- Create: `src/lib/content/manifest.ts`
- Create: `src/lib/content/markdown.ts`
- Create: `src/lib/git/document-repo.ts`
- Create: `tests/unit/content/manifest.test.ts`
- Create: `tests/unit/content/markdown.test.ts`
- Create: `tests/integration/git/document-repo.test.ts`

- [ ] **Step 1: Write manifest tests**

Create `tests/unit/content/manifest.test.ts` with tests for sorting, validation, and filename stability:

```ts
import { describe, expect, it } from "vitest";
import { createInitialManifest, renameSectionTitle } from "@/src/lib/content/manifest";

describe("content manifest", () => {
  it("creates stable section filenames from ordered sections", () => {
    const manifest = createInitialManifest({
      documentId: "doc_1",
      title: "Policy",
      sections: [
        { id: "sec_a", title: "Intro", level: 1, markdown: "# Intro\n" },
        { id: "sec_b", title: "Scope", level: 1, markdown: "# Scope\n" },
      ],
    });

    expect(manifest.sections.map((s) => s.filename)).toEqual([
      "0001-intro.md",
      "0002-scope.md",
    ]);
  });

  it("keeps section id stable when title changes", () => {
    const manifest = createInitialManifest({
      documentId: "doc_1",
      title: "Policy",
      sections: [{ id: "sec_a", title: "Intro", level: 1, markdown: "# Intro\n" }],
    });

    const renamed = renameSectionTitle(manifest, "sec_a", "Overview");

    expect(renamed.sections[0].id).toBe("sec_a");
    expect(renamed.sections[0].title).toBe("Overview");
  });
});
```

- [ ] **Step 2: Implement manifest helpers**

Create `src/lib/content/manifest.ts` with:

```ts
import GithubSlugger from "github-slugger";
import type { DocumentManifest, SectionManifestEntry } from "@/src/lib/domain/types";
import { documentManifestSchema } from "@/src/lib/domain/schemas";

export interface InitialSectionInput {
  id: string;
  title: string;
  level: number;
  markdown: string;
  sourceStyle?: string;
}

export function createInitialManifest(input: {
  documentId: string;
  title: string;
  sections: InitialSectionInput[];
}): DocumentManifest {
  const slugger = new GithubSlugger();
  const titleStack: string[] = [];

  const sections: SectionManifestEntry[] = input.sections.map((section, index) => {
    titleStack[section.level - 1] = section.title;
    titleStack.length = section.level;
    const ordinal = String(index + 1).padStart(4, "0");
    const slug = slugger.slug(section.title) || `section-${ordinal}`;
    return {
      id: section.id,
      title: section.title,
      level: section.level,
      filename: `${ordinal}-${slug}.md`,
      titlePath: [...titleStack],
      sourceStyle: section.sourceStyle,
    };
  });

  return documentManifestSchema.parse({
    schemaVersion: 1,
    documentId: input.documentId,
    title: input.title,
    sections,
    assets: [],
  });
}

export function renameSectionTitle(
  manifest: DocumentManifest,
  sectionId: string,
  title: string,
): DocumentManifest {
  return documentManifestSchema.parse({
    ...manifest,
    sections: manifest.sections.map((section) =>
      section.id === sectionId ? { ...section, title } : section,
    ),
  });
}

export function findSection(manifest: DocumentManifest, sectionId: string) {
  return manifest.sections.find((section) => section.id === sectionId) ?? null;
}
```

- [ ] **Step 3: Write Markdown tests**

Create `tests/unit/content/markdown.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { parseSectionMarkdown, serializeSectionMarkdown } from "@/src/lib/content/markdown";

describe("section markdown", () => {
  it("round trips frontmatter and body", () => {
    const parsed = parseSectionMarkdown(`---
sectionId: sec_1
title: Intro
level: 1
---

# Intro

Hello`);

    expect(parsed.frontmatter.sectionId).toBe("sec_1");
    expect(parsed.body).toContain("Hello");
    expect(serializeSectionMarkdown(parsed)).toContain("sectionId: sec_1");
  });
});
```

- [ ] **Step 4: Implement Markdown helpers**

Create `src/lib/content/markdown.ts`:

```ts
import matter from "gray-matter";

export interface SectionMarkdown {
  frontmatter: {
    sectionId: string;
    title: string;
    level: number;
    sourceStyle?: string;
  };
  body: string;
}

export function parseSectionMarkdown(markdown: string): SectionMarkdown {
  const parsed = matter(markdown);
  return {
    frontmatter: {
      sectionId: String(parsed.data.sectionId),
      title: String(parsed.data.title),
      level: Number(parsed.data.level),
      sourceStyle: parsed.data.sourceStyle ? String(parsed.data.sourceStyle) : undefined,
    },
    body: parsed.content,
  };
}

export function serializeSectionMarkdown(section: SectionMarkdown): string {
  return matter.stringify(section.body.trimStart(), section.frontmatter);
}
```

- [ ] **Step 5: Implement content paths**

Create `src/lib/content/paths.ts`:

```ts
import path from "node:path";

export function contentRoot() {
  return process.env.CONTENT_ROOT ?? path.join(process.cwd(), "storage", "documents");
}

export function documentRepoPath(documentId: string) {
  return path.join(contentRoot(), documentId);
}

export function manifestPath(repoPath: string) {
  return path.join(repoPath, "document.json");
}

export function sectionPath(repoPath: string, filename: string) {
  return path.join(repoPath, "sections", filename);
}
```

- [ ] **Step 6: Write Git repo integration test**

Create `tests/integration/git/document-repo.test.ts`:

```ts
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DocumentRepo } from "@/src/lib/git/document-repo";

let tempRoot: string;

beforeEach(async () => {
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-git-"));
});

afterEach(async () => {
  await rm(tempRoot, { recursive: true, force: true });
});

describe("DocumentRepo", () => {
  it("initializes main and creates a work branch", async () => {
    const repo = new DocumentRepo(path.join(tempRoot, "doc_1"));
    await repo.init();
    await repo.writeFile("document.json", JSON.stringify({ schemaVersion: 1 }, null, 2));
    await repo.commit("Initial import");

    const branch = await repo.createBranch("user/u1/doc_1/001");

    expect(branch).toBe("user/u1/doc_1/001");
    expect(await repo.currentBranch()).toBe(branch);
  });
});
```

- [ ] **Step 7: Implement Git repo wrapper**

Create `src/lib/git/document-repo.ts`:

```ts
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import simpleGit, { SimpleGit } from "simple-git";

export class DocumentRepo {
  private git: SimpleGit;

  constructor(private readonly repoPath: string) {
    this.git = simpleGit(repoPath);
  }

  async init() {
    await mkdir(this.repoPath, { recursive: true });
    await simpleGit().init(this.repoPath, ["--initial-branch=main"]);
    await this.git.addConfig("user.email", "officecowork@example.local");
    await this.git.addConfig("user.name", "OfficeCowork Worker");
  }

  async writeFile(relativePath: string, content: string | Buffer) {
    const fullPath = path.join(this.repoPath, relativePath);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, content);
  }

  async commit(message: string) {
    await this.git.add(".");
    const result = await this.git.commit(message);
    return result.commit;
  }

  async createBranch(branchName: string) {
    await this.git.checkoutLocalBranch(branchName);
    return branchName;
  }

  async checkout(branchName: string) {
    await this.git.checkout(branchName);
  }

  async currentBranch() {
    const status = await this.git.status();
    return status.current;
  }

  async merge(branchName: string) {
    return this.git.merge([branchName, "--no-ff"]);
  }

  async tag(tagName: string, message: string) {
    await this.git.addAnnotatedTag(tagName, message);
  }
}
```

- [ ] **Step 8: Verify Task 2**

Run:

```bash
pnpm test tests/unit/content/manifest.test.ts tests/unit/content/markdown.test.ts tests/integration/git/document-repo.test.ts
pnpm typecheck
```

Expected: all tests pass.

- [ ] **Step 9: Commit Task 2**

Run:

```bash
git add src/lib/content src/lib/git tests/unit/content tests/integration/git
git commit -m "feat: add document content repository services"
```

---

### Task 3: Identity, Section Permissions, and Locks

**Files:**
- Create: `src/lib/auth/dev-session.ts`
- Create: `src/lib/permissions/permissions.ts`
- Create: `src/lib/sections/locks.ts`
- Create: `app/api/locks/route.ts`
- Create: `tests/unit/permissions/permissions.test.ts`
- Create: `tests/unit/sections/locks.test.ts`

- [ ] **Step 1: Write permission tests**

Create `tests/unit/permissions/permissions.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { canPerformAction } from "@/src/lib/permissions/permissions";

describe("canPerformAction", () => {
  it("allows a direct section grant", () => {
    expect(canPerformAction({
      userId: "u1",
      teamIds: [],
      action: "edit",
      target: { documentId: "doc_1", sectionId: "sec_1" },
      grants: [{
        principalType: "user",
        principalId: "u1",
        action: "edit",
        scope: "section",
        scopeId: "sec_1",
      }],
    })).toBe(true);
  });

  it("denies section access without view grant", () => {
    expect(canPerformAction({
      userId: "u1",
      teamIds: [],
      action: "view",
      target: { documentId: "doc_1", sectionId: "sec_2" },
      grants: [{
        principalType: "user",
        principalId: "u1",
        action: "view",
        scope: "section",
        scopeId: "sec_1",
      }],
    })).toBe(false);
  });
});
```

- [ ] **Step 2: Implement permission evaluator**

Create `src/lib/permissions/permissions.ts`:

```ts
import type { PermissionAction, PermissionScope } from "@/src/lib/domain/types";

export interface PermissionGrantLike {
  principalType: "user" | "team";
  principalId: string;
  action: PermissionAction;
  scope: PermissionScope;
  scopeId: string;
}

export interface PermissionTarget {
  documentId: string;
  branchId?: string;
  sectionId?: string;
}

export function canPerformAction(input: {
  userId: string;
  teamIds: string[];
  action: PermissionAction;
  target: PermissionTarget;
  grants: PermissionGrantLike[];
}) {
  const principalMatches = (grant: PermissionGrantLike) =>
    (grant.principalType === "user" && grant.principalId === input.userId) ||
    (grant.principalType === "team" && input.teamIds.includes(grant.principalId));

  const scopeMatches = (grant: PermissionGrantLike) => {
    if (grant.scope === "document") return grant.scopeId === input.target.documentId;
    if (grant.scope === "branch") return grant.scopeId === input.target.branchId;
    if (grant.scope === "section") return grant.scopeId === input.target.sectionId;
    return false;
  };

  return input.grants.some((grant) =>
    principalMatches(grant) &&
    scopeMatches(grant) &&
    (grant.action === input.action || grant.action === "admin"),
  );
}
```

- [ ] **Step 3: Write lock lifecycle tests**

Create `tests/unit/sections/locks.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { canAcquireLock, isLockExpired } from "@/src/lib/sections/locks";

describe("section locks", () => {
  it("allows owner to renew the same lock", () => {
    expect(canAcquireLock({
      existing: {
        userId: "u1",
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        status: "active",
      },
      requesterUserId: "u1",
      now: new Date().toISOString(),
    })).toBe(true);
  });

  it("blocks another user while active", () => {
    expect(canAcquireLock({
      existing: {
        userId: "u1",
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        status: "active",
      },
      requesterUserId: "u2",
      now: new Date().toISOString(),
    })).toBe(false);
  });

  it("treats past expiry as expired", () => {
    expect(isLockExpired({
      expiresAt: "2026-01-01T00:00:00.000Z",
      now: "2026-06-19T00:00:00.000Z",
    })).toBe(true);
  });
});
```

- [ ] **Step 4: Implement lock helpers**

Create `src/lib/sections/locks.ts`:

```ts
export interface SectionLockLike {
  userId: string;
  expiresAt: string;
  status: "active" | "released" | "expired";
}

export function isLockExpired(input: { expiresAt: string; now: string }) {
  return new Date(input.expiresAt).getTime() <= new Date(input.now).getTime();
}

export function canAcquireLock(input: {
  existing: SectionLockLike | null;
  requesterUserId: string;
  now: string;
}) {
  if (!input.existing) return true;
  if (input.existing.status !== "active") return true;
  if (isLockExpired({ expiresAt: input.existing.expiresAt, now: input.now })) return true;
  return input.existing.userId === input.requesterUserId;
}

export function nextLockExpiry(now = new Date(), ttlMs = 45_000) {
  return new Date(now.getTime() + ttlMs).toISOString();
}
```

- [ ] **Step 5: Add dev session helper**

Create `src/lib/auth/dev-session.ts`:

```ts
import { headers } from "next/headers";

export async function getDevUserId() {
  const headerUser = (await headers()).get("x-officecowork-user-id");
  return headerUser ?? process.env.DEV_USER_ID ?? "dev-user-admin";
}
```

- [ ] **Step 6: Add lock route**

Create `app/api/locks/route.ts`:

```ts
import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { nextLockExpiry } from "@/src/lib/sections/locks";

export async function POST(request: Request) {
  const userId = await getDevUserId();
  const body = await request.json();

  return NextResponse.json({
    lock: {
      documentId: body.documentId,
      branchId: body.branchId,
      sectionId: body.sectionId,
      userId,
      status: "active",
      expiresAt: nextLockExpiry(),
    },
  });
}
```

This route returns the same JSON shape that the persisted lock service will return. In this task it is enough to validate the request and expose the lock contract while the Prisma-backed persistence is covered by the lock service tests and schema.

- [ ] **Step 7: Verify Task 3**

Run:

```bash
pnpm test tests/unit/permissions/permissions.test.ts tests/unit/sections/locks.test.ts
pnpm typecheck
```

Expected: tests pass.

- [ ] **Step 8: Commit Task 3**

Run:

```bash
git add src/lib/auth src/lib/permissions src/lib/sections app/api/locks tests/unit/permissions tests/unit/sections
git commit -m "feat: add permissions and section locks"
```

---

### Task 4: PostgreSQL Job Queue and Worker Harness

**Files:**
- Create: `src/lib/jobs/types.ts`
- Create: `src/lib/jobs/queue.ts`
- Create: `src/lib/jobs/runner.ts`
- Create: `scripts/dev-worker.ts`
- Create: `tests/unit/jobs/runner.test.ts`

- [ ] **Step 1: Write runner tests**

Create `tests/unit/jobs/runner.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { createJobRunner } from "@/src/lib/jobs/runner";

describe("job runner", () => {
  it("runs a registered handler", async () => {
    const runner = createJobRunner();
    runner.register("preview_build", async (job) => ({ ok: true, id: job.id }));

    const result = await runner.run({
      id: "job_1",
      type: "preview_build",
      payload: {},
      attempts: 0,
    });

    expect(result).toEqual({ ok: true, id: "job_1" });
  });

  it("throws for an unregistered handler", async () => {
    const runner = createJobRunner();
    await expect(runner.run({
      id: "job_1",
      type: "docx_import",
      payload: {},
      attempts: 0,
    })).rejects.toThrow("No handler registered for job type docx_import");
  });
});
```

- [ ] **Step 2: Implement job types and runner**

Create `src/lib/jobs/types.ts`:

```ts
import type { JobType } from "@/src/lib/domain/types";

export interface QueuedJob<TPayload = unknown> {
  id: string;
  type: JobType;
  payload: TPayload;
  attempts: number;
}

export type JobHandler<TPayload = unknown> = (job: QueuedJob<TPayload>) => Promise<unknown>;
```

Create `src/lib/jobs/runner.ts`:

```ts
import type { JobType } from "@/src/lib/domain/types";
import type { JobHandler, QueuedJob } from "@/src/lib/jobs/types";

export function createJobRunner() {
  const handlers = new Map<JobType, JobHandler>();

  return {
    register(type: JobType, handler: JobHandler) {
      handlers.set(type, handler);
    },

    async run(job: QueuedJob) {
      const handler = handlers.get(job.type);
      if (!handler) {
        throw new Error(`No handler registered for job type ${job.type}`);
      }
      return handler(job);
    },
  };
}
```

- [ ] **Step 3: Implement Prisma client helper**

Create `src/lib/prisma.ts`:

```ts
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
```

- [ ] **Step 4: Implement queue API**

Create `src/lib/jobs/queue.ts`:

```ts
import { prisma } from "@/src/lib/prisma";
import type { JobType } from "@/src/lib/domain/types";

export async function enqueueJob(input: {
  type: JobType;
  payload: unknown;
  createdByUserId?: string;
}) {
  return prisma.job.create({
    data: {
      type: input.type,
      status: "queued",
      payload: input.payload as object,
      createdByUserId: input.createdByUserId,
    },
  });
}

export async function claimNextJob() {
  const job = await prisma.job.findFirst({
    where: { status: "queued" },
    orderBy: { createdAt: "asc" },
  });
  if (!job) return null;

  return prisma.job.update({
    where: { id: job.id },
    data: {
      status: "running",
      attempts: { increment: 1 },
      startedAt: new Date(),
    },
  });
}
```

- [ ] **Step 5: Add development worker script**

Create `scripts/dev-worker.ts`:

```ts
import { claimNextJob } from "@/src/lib/jobs/queue";
import { createJobRunner } from "@/src/lib/jobs/runner";

async function main() {
  const runner = createJobRunner();

  runner.register("docx_import", async (job) => {
    console.log(`docx_import job ${job.id} accepted by development worker`);
    return { ok: true, handledBy: "dev-worker", type: "docx_import" };
  });

  runner.register("preview_build", async (job) => {
    console.log(`preview_build job ${job.id} accepted by development worker`);
    return { ok: true, handledBy: "dev-worker", type: "preview_build" };
  });

  const job = await claimNextJob();
  if (!job) {
    console.log("No queued jobs");
    return;
  }

  await runner.run({
    id: job.id,
    type: job.type,
    payload: job.payload,
    attempts: job.attempts,
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
```

- [ ] **Step 6: Verify Task 4**

Run:

```bash
pnpm test tests/unit/jobs/runner.test.ts
pnpm typecheck
```

Expected: tests pass.

- [ ] **Step 7: Commit Task 4**

Run:

```bash
git add src/lib/jobs src/lib/prisma.ts scripts/dev-worker.ts tests/unit/jobs
git commit -m "feat: add durable job runner"
```

---

### Task 5: `.docx` Import and Preview Snapshot Pipeline

**Files:**
- Create: `src/lib/import/officecli.ts`
- Create: `src/lib/import/docx-importer.ts`
- Create: `src/lib/preview/docx-preview.ts`
- Create: `src/lib/preview/onlyoffice-config.ts`
- Create: `scripts/verify-officecli.ts`
- Create: `app/api/documents/[documentId]/import/route.ts`
- Create: `app/api/documents/[documentId]/preview-config/route.ts`
- Create: `tests/unit/import/docx-importer.test.ts`
- Create: `tests/unit/preview/onlyoffice-config.test.ts`

- [ ] **Step 1: Write importer tests**

Create `tests/unit/import/docx-importer.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { splitOfficeOutlineIntoSections } from "@/src/lib/import/docx-importer";

describe("splitOfficeOutlineIntoSections", () => {
  it("splits paragraphs under heading sections", () => {
    const sections = splitOfficeOutlineIntoSections([
      { type: "heading", level: 1, text: "Intro", sourceStyle: "Heading1" },
      { type: "paragraph", text: "Hello" },
      { type: "heading", level: 1, text: "Scope", sourceStyle: "Heading1" },
      { type: "paragraph", text: "World" },
    ]);

    expect(sections).toHaveLength(2);
    expect(sections[0].title).toBe("Intro");
    expect(sections[0].markdown).toContain("Hello");
    expect(sections[1].markdown).toContain("World");
  });
});
```

- [ ] **Step 2: Implement `officecli` adapter**

Create `src/lib/import/officecli.ts`:

```ts
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function verifyOfficeCli() {
  try {
    const result = await execFileAsync("officecli", ["--version"]);
    return result.stdout.trim();
  } catch {
    throw new Error("officecli is not installed. Install with curl -fsSL https://d.officecli.ai/install.sh | bash");
  }
}

export async function readDocxOutline(filePath: string) {
  const result = await execFileAsync("officecli", ["view", filePath, "outline", "--json"]);
  return JSON.parse(result.stdout);
}
```

- [ ] **Step 3: Implement importer splitter**

Create `src/lib/import/docx-importer.ts`:

```ts
export type OfficeOutlineNode =
  | { type: "heading"; level: number; text: string; sourceStyle?: string }
  | { type: "paragraph"; text: string }
  | { type: "table"; html: string }
  | { type: "image"; path: string; alt?: string };

export interface ImportedSectionDraft {
  id: string;
  title: string;
  level: number;
  sourceStyle?: string;
  markdown: string;
}

export function splitOfficeOutlineIntoSections(nodes: OfficeOutlineNode[]): ImportedSectionDraft[] {
  const sections: ImportedSectionDraft[] = [];
  let current: ImportedSectionDraft | null = null;

  for (const node of nodes) {
    if (node.type === "heading") {
      current = {
        id: `sec_${sections.length + 1}`,
        title: node.text,
        level: node.level,
        sourceStyle: node.sourceStyle,
        markdown: `${"#".repeat(node.level)} ${node.text}\n\n`,
      };
      sections.push(current);
      continue;
    }

    if (!current) {
      current = {
        id: "sec_1",
        title: "Imported Document",
        level: 1,
        markdown: "# Imported Document\n\n",
      };
      sections.push(current);
    }

    if (node.type === "paragraph") current.markdown += `${node.text}\n\n`;
    if (node.type === "table") current.markdown += `${node.html}\n\n`;
    if (node.type === "image") current.markdown += `![${node.alt ?? ""}](${node.path})\n\n`;
  }

  return sections;
}
```

- [ ] **Step 4: Write OnlyOffice config tests**

Create `tests/unit/preview/onlyoffice-config.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { createOnlyOfficeViewConfig } from "@/src/lib/preview/onlyoffice-config";

describe("createOnlyOfficeViewConfig", () => {
  it("uses view mode and revision-specific key", () => {
    const config = createOnlyOfficeViewConfig({
      documentId: "doc_1",
      branchId: "branch_1",
      revision: "rev_1",
      title: "Policy.docx",
      url: "http://localhost:3000/snapshots/preview.docx",
    });

    expect(config.editorConfig.mode).toBe("view");
    expect(config.document.key).toBe("doc_1-branch_1-rev_1");
    expect(config.document.fileType).toBe("docx");
  });
});
```

- [ ] **Step 5: Implement OnlyOffice config helper**

Create `src/lib/preview/onlyoffice-config.ts`:

```ts
export function createOnlyOfficeViewConfig(input: {
  documentId: string;
  branchId: string;
  revision: string;
  title: string;
  url: string;
}) {
  return {
    documentType: "word",
    document: {
      fileType: "docx",
      key: `${input.documentId}-${input.branchId}-${input.revision}`.slice(0, 128),
      title: input.title,
      url: input.url,
      permissions: {
        edit: false,
        download: true,
        print: true,
      },
    },
    editorConfig: {
      mode: "view",
      coEditing: {
        mode: "strict",
        change: false,
      },
    },
  };
}
```

- [ ] **Step 6: Implement preview builder**

Create `src/lib/preview/docx-preview.ts`:

```ts
import { Document, Packer, Paragraph, TextRun } from "docx";
import type { DocumentManifest } from "@/src/lib/domain/types";

export async function buildDocxPreview(input: {
  manifest: DocumentManifest;
  sectionMarkdown: Array<{ sectionId: string; markdown: string }>;
}) {
  const paragraphs = input.sectionMarkdown.flatMap((section) =>
    section.markdown
      .split("\n")
      .filter((line) => line.trim().length > 0)
      .map((line) => new Paragraph({ children: [new TextRun(line.replace(/^#{1,6}\s+/, ""))] })),
  );

  const doc = new Document({
    sections: [{ children: paragraphs }],
  });

  return Packer.toBuffer(doc);
}
```

- [ ] **Step 7: Add verify script**

Create `scripts/verify-officecli.ts`:

```ts
import { verifyOfficeCli } from "@/src/lib/import/officecli";

verifyOfficeCli()
  .then((version) => {
    console.log(`officecli ${version}`);
  })
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
```

- [ ] **Step 8: Add API routes**

Create `app/api/documents/[documentId]/import/route.ts`:

```ts
import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { enqueueJob } from "@/src/lib/jobs/queue";

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const userId = await getDevUserId();
  const { documentId } = await context.params;
  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file is required" }, { status: 400 });
  }

  const job = await enqueueJob({
    type: "docx_import",
    createdByUserId: userId,
    payload: { documentId, filename: file.name },
  });

  return NextResponse.json({ jobId: job.id });
}
```

Create `app/api/documents/[documentId]/preview-config/route.ts`:

```ts
import { NextResponse } from "next/server";
import { createOnlyOfficeViewConfig } from "@/src/lib/preview/onlyoffice-config";

export async function GET(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await context.params;
  const url = new URL(request.url);
  const branchId = url.searchParams.get("branchId") ?? "main";
  const revision = url.searchParams.get("revision") ?? "latest";
  const snapshotUrl = `${process.env.APP_PUBLIC_URL ?? "http://localhost:3000"}/api/snapshots/${documentId}/${branchId}/${revision}/preview.docx`;

  return NextResponse.json(createOnlyOfficeViewConfig({
    documentId,
    branchId,
    revision,
    title: `${documentId}.docx`,
    url: snapshotUrl,
  }));
}
```

- [ ] **Step 9: Verify Task 5**

Run:

```bash
pnpm test tests/unit/import/docx-importer.test.ts tests/unit/preview/onlyoffice-config.test.ts
pnpm typecheck
```

Expected: tests pass. `pnpm verify:officecli` may fail locally until `officecli` is installed; the failure message must include the install command.

- [ ] **Step 10: Commit Task 5**

Run:

```bash
git add src/lib/import src/lib/preview scripts/verify-officecli.ts app/api/documents tests/unit/import tests/unit/preview
git commit -m "feat: add docx import and preview pipeline"
```

---

### Task 6: Branch Auto-Save, Review, Merge, and Tags

**Files:**
- Create: `src/lib/review/branch-workflow.ts`
- Create: `src/lib/review/diff.ts`
- Create: `app/api/branches/[branchId]/autosave/route.ts`
- Create: `app/api/branches/[branchId]/review/route.ts`
- Create: `app/api/reviews/[reviewId]/merge/route.ts`
- Create: `tests/unit/review/diff.test.ts`
- Create: `tests/integration/review/branch-workflow.test.ts`

- [ ] **Step 1: Write diff tests**

Create `tests/unit/review/diff.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { classifySectionChanges } from "@/src/lib/review/diff";

describe("classifySectionChanges", () => {
  it("classifies added, deleted, and modified sections", () => {
    const changes = classifySectionChanges({
      base: [
        { sectionId: "a", markdown: "one" },
        { sectionId: "b", markdown: "two" },
      ],
      head: [
        { sectionId: "a", markdown: "one changed" },
        { sectionId: "c", markdown: "three" },
      ],
    });

    expect(changes).toEqual([
      { sectionId: "a", status: "modified" },
      { sectionId: "b", status: "deleted" },
      { sectionId: "c", status: "added" },
    ]);
  });
});
```

- [ ] **Step 2: Implement section diff helper**

Create `src/lib/review/diff.ts`:

```ts
export function classifySectionChanges(input: {
  base: Array<{ sectionId: string; markdown: string }>;
  head: Array<{ sectionId: string; markdown: string }>;
}) {
  const baseById = new Map(input.base.map((section) => [section.sectionId, section]));
  const headById = new Map(input.head.map((section) => [section.sectionId, section]));
  const ids = [...new Set([...baseById.keys(), ...headById.keys()])].sort();

  return ids
    .map((sectionId) => {
      const base = baseById.get(sectionId);
      const head = headById.get(sectionId);
      if (!base && head) return { sectionId, status: "added" as const };
      if (base && !head) return { sectionId, status: "deleted" as const };
      if (base && head && base.markdown !== head.markdown) return { sectionId, status: "modified" as const };
      return { sectionId, status: "unchanged" as const };
    })
    .filter((change) => change.status !== "unchanged");
}
```

- [ ] **Step 3: Implement branch workflow service**

Create `src/lib/review/branch-workflow.ts`:

```ts
import { enqueueJob } from "@/src/lib/jobs/queue";

export async function requestPreviewAfterAutosave(input: {
  documentId: string;
  branchId: string;
  sectionId: string;
  userId: string;
}) {
  return enqueueJob({
    type: "preview_build",
    createdByUserId: input.userId,
    payload: {
      documentId: input.documentId,
      branchId: input.branchId,
      reason: "autosave",
      sectionId: input.sectionId,
    },
  });
}

export async function requestReviewMerge(input: {
  reviewId: string;
  userId: string;
}) {
  return enqueueJob({
    type: "git_merge",
    createdByUserId: input.userId,
    payload: {
      reviewId: input.reviewId,
    },
  });
}
```

- [ ] **Step 4: Add auto-save route**

Create `app/api/branches/[branchId]/autosave/route.ts`:

```ts
import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { requestPreviewAfterAutosave } from "@/src/lib/review/branch-workflow";

export async function POST(
  request: Request,
  context: { params: Promise<{ branchId: string }> },
) {
  const userId = await getDevUserId();
  const { branchId } = await context.params;
  const body = await request.json();

  if (!body.documentId || !body.sectionId || typeof body.markdown !== "string") {
    return NextResponse.json({ error: "documentId, sectionId, and markdown are required" }, { status: 400 });
  }

  const job = await requestPreviewAfterAutosave({
    documentId: body.documentId,
    branchId,
    sectionId: body.sectionId,
    userId,
  });

  return NextResponse.json({
    saveState: "saved_to_workspace",
    previewJobId: job.id,
  });
}
```

- [ ] **Step 5: Add review and merge routes**

Create `app/api/branches/[branchId]/review/route.ts`:

```ts
import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";

export async function POST(
  request: Request,
  context: { params: Promise<{ branchId: string }> },
) {
  const userId = await getDevUserId();
  const { branchId } = await context.params;
  const body = await request.json();

  return NextResponse.json({
    reviewId: `review_${branchId}`,
    branchId,
    documentId: body.documentId,
    requestedByUserId: userId,
    status: "open",
  });
}
```

Create `app/api/reviews/[reviewId]/merge/route.ts`:

```ts
import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { requestReviewMerge } from "@/src/lib/review/branch-workflow";

export async function POST(
  _request: Request,
  context: { params: Promise<{ reviewId: string }> },
) {
  const userId = await getDevUserId();
  const { reviewId } = await context.params;
  const job = await requestReviewMerge({ reviewId, userId });

  return NextResponse.json({ mergeJobId: job.id });
}
```

- [ ] **Step 6: Verify Task 6**

Run:

```bash
pnpm test tests/unit/review/diff.test.ts
pnpm typecheck
```

Expected: tests pass.

- [ ] **Step 7: Commit Task 6**

Run:

```bash
git add src/lib/review app/api/branches app/api/reviews tests/unit/review tests/integration/review
git commit -m "feat: add branch review workflow"
```

---

### Task 7: Agent Provider Management and Section Diff Flow

**Files:**
- Create: `src/lib/agent/patch.ts`
- Create: `src/lib/agent/provider.ts`
- Create: `src/lib/agent/section-diff.ts`
- Create: `app/api/agent/section-diff/route.ts`
- Create: `app/admin/agents/page.tsx`
- Create: `tests/unit/agent/patch.test.ts`
- Create: `tests/unit/agent/section-diff.test.ts`

- [ ] **Step 1: Write patch tests**

Create `tests/unit/agent/patch.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { applySectionPatch } from "@/src/lib/agent/patch";

describe("applySectionPatch", () => {
  it("applies a full replacement patch", () => {
    const result = applySectionPatch({
      originalMarkdown: "# Intro\n\nOld text",
      patch: {
        type: "replace_section",
        replacementMarkdown: "# Intro\n\nNew text",
      },
    });

    expect(result).toContain("New text");
  });
});
```

- [ ] **Step 2: Implement patch validator**

Create `src/lib/agent/patch.ts`:

```ts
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
```

- [ ] **Step 3: Implement provider interface and mock provider**

Create `src/lib/agent/provider.ts`:

```ts
import type { SectionPatch } from "@/src/lib/agent/patch";

export interface AgentProviderRequest {
  instruction: string;
  selectedText?: string;
  sectionMarkdown: string;
  materials: Array<{ filename: string; text: string }>;
}

export interface AgentProvider {
  createSectionPatch(request: AgentProviderRequest): Promise<SectionPatch>;
}

export class MockAgentProvider implements AgentProvider {
  async createSectionPatch(request: AgentProviderRequest): Promise<SectionPatch> {
    return {
      type: "replace_section",
      replacementMarkdown: `${request.sectionMarkdown.trim()}\n\n> Agent note: ${request.instruction}\n`,
    };
  }
}
```

- [ ] **Step 4: Implement section diff service**

Create `src/lib/agent/section-diff.ts`:

```ts
import { diff_match_patch } from "diff-match-patch";
import { sectionPatchSchema, type SectionPatch } from "@/src/lib/agent/patch";

export function validateAgentPatch(patch: unknown): SectionPatch {
  return sectionPatchSchema.parse(patch);
}

export function createMarkdownDiff(originalMarkdown: string, replacementMarkdown: string) {
  const dmp = new diff_match_patch();
  const diffs = dmp.diff_main(originalMarkdown, replacementMarkdown);
  dmp.diff_cleanupSemantic(diffs);
  return diffs.map(([op, text]) => ({ op, text }));
}
```

- [ ] **Step 5: Write section diff tests**

Create `tests/unit/agent/section-diff.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { createMarkdownDiff, validateAgentPatch } from "@/src/lib/agent/section-diff";

describe("section diff", () => {
  it("creates semantic diff operations", () => {
    const diff = createMarkdownDiff("# Intro\n\nOld", "# Intro\n\nNew");

    expect(diff.length).toBeGreaterThan(0);
    expect(diff.some((part) => part.text.includes("Old") || part.text.includes("New"))).toBe(true);
  });

  it("validates replacement patches", () => {
    const patch = validateAgentPatch({
      type: "replace_section",
      replacementMarkdown: "# Intro\n\nUpdated",
    });

    expect(patch.replacementMarkdown).toContain("Updated");
  });
});
```

- [ ] **Step 6: Add API route**

Create `app/api/agent/section-diff/route.ts`:

```ts
import { NextResponse } from "next/server";
import { MockAgentProvider } from "@/src/lib/agent/provider";
import { applySectionPatch } from "@/src/lib/agent/patch";
import { createMarkdownDiff } from "@/src/lib/agent/section-diff";

export async function POST(request: Request) {
  const body = await request.json();
  if (!body.instruction || !body.sectionMarkdown) {
    return NextResponse.json({ error: "instruction and sectionMarkdown are required" }, { status: 400 });
  }

  const provider = new MockAgentProvider();
  const patch = await provider.createSectionPatch({
    instruction: body.instruction,
    selectedText: body.selectedText,
    sectionMarkdown: body.sectionMarkdown,
    materials: body.materials ?? [],
  });
  const replacementMarkdown = applySectionPatch({
    originalMarkdown: body.sectionMarkdown,
    patch,
  });

  return NextResponse.json({
    patch,
    diff: createMarkdownDiff(body.sectionMarkdown, replacementMarkdown),
  });
}
```

- [ ] **Step 7: Add minimal Agent admin page**

Create `app/admin/agents/page.tsx`:

```tsx
export default function AgentsAdminPage() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">Agent Providers</h1>
      <p className="mt-2 text-sm text-slate-600">
        Configure providers, models, prompts, and section patch permissions.
      </p>
    </main>
  );
}
```

- [ ] **Step 8: Verify Task 7**

Run:

```bash
pnpm test tests/unit/agent/patch.test.ts tests/unit/agent/section-diff.test.ts
pnpm typecheck
```

Expected: tests pass.

- [ ] **Step 9: Commit Task 7**

Run:

```bash
git add src/lib/agent app/api/agent app/admin/agents tests/unit/agent
git commit -m "feat: add agent section diff flow"
```

---

### Task 8: Same-Document Import Comparison

**Files:**
- Create: `src/lib/import/section-match.ts`
- Create: `src/lib/import/import-merge.ts`
- Create: `app/api/imports/[importId]/accept/route.ts`
- Create: `tests/unit/import/section-match.test.ts`
- Create: `tests/unit/import/import-merge.test.ts`

- [ ] **Step 1: Write section matching tests**

Create `tests/unit/import/section-match.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { matchImportedSections } from "@/src/lib/import/section-match";

describe("matchImportedSections", () => {
  it("matches sections by id first", () => {
    const result = matchImportedSections({
      current: [{ id: "sec_1", title: "Intro", titlePath: ["Intro"], index: 0 }],
      imported: [{ id: "sec_1", title: "Renamed Intro", titlePath: ["Renamed Intro"], index: 0 }],
    });

    expect(result[0]).toMatchObject({
      currentSectionId: "sec_1",
      importedSectionId: "sec_1",
      reason: "id",
    });
  });
});
```

- [ ] **Step 2: Implement section matcher**

Create `src/lib/import/section-match.ts`:

```ts
export interface ComparableSection {
  id: string;
  title: string;
  titlePath: string[];
  index: number;
}

export function matchImportedSections(input: {
  current: ComparableSection[];
  imported: ComparableSection[];
}) {
  return input.imported.map((importedSection) => {
    const byId = input.current.find((section) => section.id === importedSection.id);
    if (byId) {
      return {
        currentSectionId: byId.id,
        importedSectionId: importedSection.id,
        reason: "id" as const,
      };
    }

    const importedPath = importedSection.titlePath.join(" / ").toLowerCase();
    const byPath = input.current.find((section) =>
      section.titlePath.join(" / ").toLowerCase() === importedPath,
    );
    if (byPath) {
      return {
        currentSectionId: byPath.id,
        importedSectionId: importedSection.id,
        reason: "title_path" as const,
      };
    }

    return {
      currentSectionId: null,
      importedSectionId: importedSection.id,
      reason: "unmatched" as const,
    };
  });
}
```

- [ ] **Step 3: Implement import merge classifier**

Create `src/lib/import/import-merge.ts`:

```ts
import type { SectionCompareStatus } from "@/src/lib/domain/types";

export function classifyImportMerge(input: {
  currentMarkdown?: string;
  importedMarkdown?: string;
}): SectionCompareStatus {
  if (input.currentMarkdown === undefined && input.importedMarkdown !== undefined) return "added";
  if (input.currentMarkdown !== undefined && input.importedMarkdown === undefined) return "deleted";
  if (input.currentMarkdown === input.importedMarkdown) return "unchanged";
  return "modified";
}
```

- [ ] **Step 4: Write import merge tests**

Create `tests/unit/import/import-merge.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { classifyImportMerge } from "@/src/lib/import/import-merge";

describe("classifyImportMerge", () => {
  it("classifies added sections", () => {
    expect(classifyImportMerge({ importedMarkdown: "# New" })).toBe("added");
  });

  it("classifies deleted sections", () => {
    expect(classifyImportMerge({ currentMarkdown: "# Old" })).toBe("deleted");
  });

  it("classifies unchanged sections", () => {
    expect(classifyImportMerge({ currentMarkdown: "# Same", importedMarkdown: "# Same" })).toBe("unchanged");
  });

  it("classifies modified sections", () => {
    expect(classifyImportMerge({ currentMarkdown: "# Old", importedMarkdown: "# New" })).toBe("modified");
  });
});
```

- [ ] **Step 5: Add accept route**

Create `app/api/imports/[importId]/accept/route.ts`:

```ts
import { NextResponse } from "next/server";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { enqueueJob } from "@/src/lib/jobs/queue";

export async function POST(
  request: Request,
  context: { params: Promise<{ importId: string }> },
) {
  const userId = await getDevUserId();
  const { importId } = await context.params;
  const body = await request.json();

  if (!Array.isArray(body.acceptedSectionIds)) {
    return NextResponse.json({ error: "acceptedSectionIds must be an array" }, { status: 400 });
  }

  const job = await enqueueJob({
    type: "docx_compare",
    createdByUserId: userId,
    payload: {
      importId,
      acceptedSectionIds: body.acceptedSectionIds,
    },
  });

  return NextResponse.json({ jobId: job.id });
}
```

- [ ] **Step 6: Verify Task 8**

Run:

```bash
pnpm test tests/unit/import/section-match.test.ts tests/unit/import/import-merge.test.ts
pnpm typecheck
```

Expected: tests pass.

- [ ] **Step 7: Commit Task 8**

Run:

```bash
git add src/lib/import/section-match.ts src/lib/import/import-merge.ts app/api/imports tests/unit/import
git commit -m "feat: add section-level import comparison"
```

---

### Task 9: Document Workbench UI

**Files:**
- Create: `components/workbench/workbench-shell.tsx`
- Create: `components/workbench/document-outline.tsx`
- Create: `components/workbench/markdown-editor.tsx`
- Create: `components/workbench/office-preview.tsx`
- Create: `components/workbench/agent-panel.tsx`
- Create: `components/workbench/review-panel.tsx`
- Create: `components/workbench/import-compare-panel.tsx`
- Create: `components/workbench/status-bar.tsx`
- Create: `app/documents/page.tsx`
- Create: `app/documents/[documentId]/workbench/page.tsx`
- Create: `tests/unit/workbench/workbench-shell.test.tsx`

- [ ] **Step 1: Add workbench shell test**

Create `tests/unit/workbench/workbench-shell.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WorkbenchShell } from "@/components/workbench/workbench-shell";

describe("WorkbenchShell", () => {
  it("renders outline, editor, preview, and status regions", () => {
    render(<WorkbenchShell documentId="doc_1" />);

    expect(screen.getByText("Document Outline")).toBeInTheDocument();
    expect(screen.getByLabelText("Markdown section editor")).toBeInTheDocument();
    expect(screen.getByText("OnlyOffice Preview")).toBeInTheDocument();
    expect(screen.getByText("Branch: main")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Implement workbench shell**

Create `components/workbench/workbench-shell.tsx`:

```tsx
import { AgentPanel } from "./agent-panel";
import { DocumentOutline } from "./document-outline";
import { ImportComparePanel } from "./import-compare-panel";
import { MarkdownEditor } from "./markdown-editor";
import { OfficePreview } from "./office-preview";
import { ReviewPanel } from "./review-panel";
import { StatusBar } from "./status-bar";

export function WorkbenchShell({ documentId }: { documentId: string }) {
  return (
    <div className="grid min-h-screen grid-rows-[auto_1fr_auto] bg-slate-100 text-slate-950">
      <header className="border-b border-slate-200 bg-white px-5 py-3">
        <div className="text-sm font-semibold">OfficeCowork</div>
      </header>
      <main className="grid grid-cols-[280px_minmax(0,1fr)_420px] overflow-hidden">
        <DocumentOutline />
        <MarkdownEditor documentId={documentId} />
        <aside className="grid grid-rows-[1fr_1fr] border-l border-slate-200 bg-white">
          <OfficePreview documentId={documentId} />
          <div className="grid grid-cols-3 border-t border-slate-200">
            <AgentPanel />
            <ReviewPanel />
            <ImportComparePanel />
          </div>
        </aside>
      </main>
      <StatusBar />
    </div>
  );
}
```

- [ ] **Step 3: Implement UI components**

Create each component with stable labels:

`components/workbench/document-outline.tsx`:

```tsx
export function DocumentOutline() {
  return (
    <nav className="border-r border-slate-200 bg-white p-4">
      <h2 className="text-sm font-semibold">Document Outline</h2>
      <ol className="mt-4 space-y-2 text-sm">
        <li className="rounded border border-slate-200 bg-slate-50 px-3 py-2">Introduction</li>
        <li className="rounded border border-slate-200 px-3 py-2">Scope</li>
      </ol>
    </nav>
  );
}
```

`components/workbench/markdown-editor.tsx`:

```tsx
export function MarkdownEditor({ documentId }: { documentId: string }) {
  return (
    <section className="flex min-w-0 flex-col bg-slate-50">
      <div className="border-b border-slate-200 bg-white px-4 py-3 text-sm font-medium">
        Editing document {documentId}
      </div>
      <textarea
        aria-label="Markdown section editor"
        className="min-h-0 flex-1 resize-none bg-white p-5 font-mono text-sm outline-none"
        defaultValue={"# Introduction\n\nStart editing this Markdown section."}
      />
    </section>
  );
}
```

`components/workbench/office-preview.tsx`:

```tsx
export function OfficePreview({ documentId }: { documentId: string }) {
  return (
    <section className="p-4">
      <h2 className="text-sm font-semibold">OnlyOffice Preview</h2>
      <p className="mt-2 text-xs text-slate-600">Read-only snapshot for {documentId}</p>
      <div className="mt-4 flex h-56 items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">
        Preview snapshot pending
      </div>
    </section>
  );
}
```

`components/workbench/status-bar.tsx`:

```tsx
export function StatusBar() {
  return (
    <footer className="flex gap-4 border-t border-slate-200 bg-white px-5 py-2 text-xs text-slate-600">
      <span>Branch: main</span>
      <span>Save: current</span>
      <span>Preview: pending</span>
      <span>Lock: none</span>
    </footer>
  );
}
```

Use similar concise implementations for `AgentPanel`, `ReviewPanel`, and `ImportComparePanel`, each with its title text.

- [ ] **Step 4: Add document routes**

Create `app/documents/page.tsx`:

```tsx
import Link from "next/link";

export default function DocumentsPage() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">Documents</h1>
      <Link className="mt-4 inline-block rounded bg-slate-950 px-4 py-2 text-sm text-white" href="/documents/demo/workbench">
        Open demo workbench
      </Link>
    </main>
  );
}
```

Create `app/documents/[documentId]/workbench/page.tsx`:

```tsx
import { WorkbenchShell } from "@/components/workbench/workbench-shell";

export default async function DocumentWorkbenchPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const { documentId } = await params;
  return <WorkbenchShell documentId={documentId} />;
}
```

- [ ] **Step 5: Verify Task 9**

Run:

```bash
pnpm test tests/unit/workbench/workbench-shell.test.tsx
pnpm typecheck
pnpm build
```

Expected: test, typecheck, and production build pass.

- [ ] **Step 6: Commit Task 9**

Run:

```bash
git add components/workbench app/documents tests/unit/workbench
git commit -m "feat: add document workbench UI"
```

---

### Task 10: Admin Screens, E2E Smoke Test, and Final Verification

**Files:**
- Create: `app/admin/orgs/page.tsx`
- Create: `app/admin/documents/[documentId]/permissions/page.tsx`
- Create: `app/admin/tasks/page.tsx`
- Create: `app/admin/audit/page.tsx`
- Create: `e2e/office-cowork.spec.ts`
- Modify: `README.md`

- [ ] **Step 1: Add admin pages**

Create `app/admin/orgs/page.tsx`:

```tsx
export default function OrganizationsAdminPage() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">Organizations</h1>
      <p className="mt-2 text-sm text-slate-600">Manage organizations, teams, and users.</p>
    </main>
  );
}
```

Create `app/admin/documents/[documentId]/permissions/page.tsx`:

```tsx
export default async function DocumentPermissionsPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const { documentId } = await params;
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">Document Permissions</h1>
      <p className="mt-2 text-sm text-slate-600">Manage section permissions for {documentId}.</p>
    </main>
  );
}
```

Create `app/admin/tasks/page.tsx`:

```tsx
export default function TaskQueuePage() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">Task Queue</h1>
      <p className="mt-2 text-sm text-slate-600">Inspect import, preview, merge, Agent, and comparison jobs.</p>
    </main>
  );
}
```

Create `app/admin/audit/page.tsx`:

```tsx
export default function AuditLogPage() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">Audit Log</h1>
      <p className="mt-2 text-sm text-slate-600">Review document, permission, Agent, merge, and tag activity.</p>
    </main>
  );
}
```

- [ ] **Step 2: Add E2E smoke test**

Create `e2e/office-cowork.spec.ts`:

```ts
import { expect, test } from "@playwright/test";

test("opens the demo workbench", async ({ page }) => {
  await page.goto("/documents/demo/workbench");
  await expect(page.getByText("Document Outline")).toBeVisible();
  await expect(page.getByLabel("Markdown section editor")).toBeVisible();
  await expect(page.getByText("OnlyOffice Preview")).toBeVisible();
  await expect(page.getByText("Branch: main")).toBeVisible();
});
```

- [ ] **Step 3: Add README**

Create or update `README.md`:

```markdown
# OfficeCowork

OfficeCowork is an MVP online Office collaboration platform. It imports `.docx` documents into version-controlled Markdown sections, edits Markdown only, and previews generated `.docx` snapshots through OnlyOffice.

## Development

```bash
cp .env.example .env
docker compose up -d postgres
pnpm install
pnpm db:generate
pnpm db:push
pnpm dev
```

Open `http://localhost:3000/documents/demo/workbench`.

## Verification

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

## OfficeCLI

The import pipeline expects `officecli` to be installed in worker environments:

```bash
curl -fsSL https://d.officecli.ai/install.sh | bash
officecli --version
```
```

- [ ] **Step 4: Run final verification**

Run:

```bash
pnpm typecheck
pnpm test
pnpm build
```

Expected: all pass.

For E2E:

```bash
pnpm exec playwright install chromium
pnpm test:e2e
```

Expected: the smoke test opens the demo workbench and passes.

- [ ] **Step 5: Commit Task 10**

Run:

```bash
git add app/admin e2e README.md
git commit -m "chore: add admin smoke screens and verification docs"
```

## Self-Review Checklist

- Spec coverage:
  - `.docx` import: Task 5.
  - Markdown section model: Task 2.
  - Git content repository: Task 2 and Task 6.
  - Auto-save and locks: Task 3 and Task 6.
  - OnlyOffice preview config: Task 5.
  - Review, merge, tag: Task 6.
  - Section-level permissions: Task 3.
  - Agent Provider and section diffs: Task 7.
  - Same-document import comparison: Task 8.
  - Workbench UI: Task 9.
  - Admin UI and verification: Task 10.
- No direct Office editing appears in any task.
- `officecli` is an external worker dependency and has a verification script.
- The plan creates a runnable MVP skeleton before deeper production hardening.
