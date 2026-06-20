import { rm } from "node:fs/promises";
import { expect, test } from "playwright/test";

import { prisma } from "../src/lib/prisma";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await prisma.organization.upsert({
    where: { id: "dev-org" },
    update: { name: "OfficeCowork Dev" },
    create: {
      id: "dev-org",
      name: "OfficeCowork Dev",
    },
  });

  await prisma.user.upsert({
    where: { id: "dev-user-admin" },
    update: {
      email: "admin@officecowork.local",
      name: "OfficeCowork Admin",
    },
    create: {
      id: "dev-user-admin",
      email: "admin@officecowork.local",
      name: "OfficeCowork Admin",
    },
  });
});

test.afterAll(async () => {
  const documents = await prisma.document.findMany({
    where: {
      title: {
        startsWith: "E2E ",
      },
    },
    select: {
      repoPath: true,
    },
  });

  await prisma.document.deleteMany({
    where: {
      title: {
        startsWith: "E2E ",
      },
    },
  });
  await Promise.all(documents.map((document) => (
    rm(document.repoPath, { recursive: true, force: true })
  )));
  await prisma.documentFolder.deleteMany({
    where: {
      name: {
        startsWith: "E2E Folder ",
      },
    },
  });

  await prisma.$disconnect();
});

test("signs in, creates a document, edits markdown, opens versions, and views tasks", async ({ context, page }) => {
  await context.clearCookies();
  await page.goto("/login?lang=en");

  await page.getByLabel("Email or user ID").fill("admin@officecowork.local");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/\?lang=en$/);
  await expect(page.getByRole("link", { name: "Documents" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tasks" })).toBeVisible();
  await expect(page.getByRole("tree", { name: "File tree" })).toBeVisible();

  const suffix = Date.now();
  const folderName = `E2E Folder ${suffix}`;
  const title = `E2E Contract ${suffix}`;

  await page.getByRole("button", { name: "Add folder at root" }).click();
  await page.getByLabel("Folder name").fill(folderName);
  await page.getByRole("button", { name: "Create folder" }).click();
  await expect(page.getByRole("button", { name: new RegExp(`^${folderName} 0$`) })).toBeVisible();

  await page.getByRole("button", { name: new RegExp(`^${folderName} 0$`) }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Add document in folder" }).click();
  await expect(page.getByText(`Create in: ${folderName}`)).toBeVisible();

  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Initial Markdown").fill("# Introduction\n\nOriginal content.\n\n# Scope\n\nInitial scope.");
  await page.getByRole("button", { name: "Create and open" }).click();

  await expect(page).toHaveURL(/\/documents\/doc_[^/]+\/workbench(\?lang=en)?$/);
  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByRole("button", { name: "Current document" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Document Outline")).toBeVisible();
  await expect(page.getByLabel("Markdown section editor")).toBeVisible();
  await expect(page.getByText("OnlyOffice Preview")).toBeVisible();

  await page.getByLabel("Markdown section editor").fill("# Introduction\n\nUpdated content from E2E.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Save: No uncommitted changes")).toBeVisible();

  await page.getByRole("button", { name: "Versions" }).click();
  await expect(page.getByText("Version list")).toBeVisible();
  await expect(page.getByText("Version preview")).toBeVisible();
  await expect(page.getByText("Current version").first()).toBeVisible();

  await page.goto("/tasks?lang=en");
  await expect(page).toHaveURL(/\/tasks\?lang=en$/);
  await expect(page.getByRole("heading", { name: "Task Queue" })).toBeVisible();
  await expect(page.getByText("preview_build").first()).toBeVisible();
  await expect(page.getByText(title).first()).toBeVisible();
});
