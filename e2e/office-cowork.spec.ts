import { rm } from "node:fs/promises";
import { expect, test } from "playwright/test";

import { prisma } from "../src/lib/prisma";

test.describe.configure({ mode: "serial" });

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

  await prisma.agent.deleteMany({
    where: {
      name: {
        startsWith: "E2E Agent ",
      },
    },
  });
  await prisma.agentProvider.deleteMany({
    where: {
      name: {
        startsWith: "E2E Provider ",
      },
    },
  });

  await prisma.organization.deleteMany({
    where: {
      name: {
        startsWith: "E2E Org ",
      },
    },
  });
  await prisma.user.deleteMany({
    where: {
      id: {
        startsWith: "e2e-user-",
      },
    },
  });

  await prisma.$disconnect();
});

test("creates a real document and edits its workbench", async ({ page }) => {
  await page.goto("/documents");

  const title = `E2E Contract ${Date.now()}`;
  const folderName = `E2E Folder ${Date.now()}`;
  await page.getByPlaceholder("Folder name").fill(folderName);
  await page.getByRole("button", { name: "Create folder" }).click();
  await expect(page.getByRole("button", { name: new RegExp(folderName) })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(folderName) }).click();
  await expect(page.getByText(`Target: ${folderName}`)).toBeVisible();

  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Initial Markdown").fill("# Introduction\n\nOriginal content.\n\n# Scope\n\nInitial scope.");
  await page.getByRole("button", { name: /create and open/i }).click();

  await expect(page).toHaveURL(/\/documents\/doc_[^/]+\/workbench$/);

  await expect(page.getByText("Document Outline")).toBeVisible();
  await expect(page.getByLabel("Markdown section editor")).toBeVisible();
  await expect(page.getByText("OnlyOffice Preview")).toBeVisible();
  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByText("Branch: draft").first()).toBeVisible();
  await expect(page.getByText("Save: current")).toBeVisible();

  await page.getByLabel("Markdown section editor").fill("# Introduction\n\nUpdated content from E2E.");
  await page.getByRole("button", { name: /commit checkpoint/i }).click();

  await expect(page.getByText("Save: saved_to_workspace")).toBeVisible();
  await page.getByRole("button", { name: "Request review" }).click();
  await expect(page.getByText("Review status: open")).toBeVisible();
  await page.getByRole("button", { name: "Approve review" }).click();
  await expect(page.getByText("Review status: approved")).toBeVisible();
  await page.getByRole("button", { name: "Merge review" }).click();
  await expect(page.getByText(/Merge job:/)).toBeVisible();

  const documentId = /\/documents\/([^/]+)\/workbench$/.exec(page.url())?.[1];
  expect(documentId).toBeTruthy();
  await page.goto(`/admin/documents/${documentId}/permissions`);
  await page.getByLabel("Action").selectOption("edit");
  await page.getByLabel("Target").selectOption({ label: "Section · Introduction" });
  await page.getByRole("button", { name: "Create grant" }).click();

  await expect(page.getByText(`${documentId}:sec_1`)).toBeVisible();
  await page.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByText("No permission grants configured for this document.")).toBeVisible();

  await page.goto("/admin/tasks");
  await expect(page.getByText("preview_build").first()).toBeVisible();
  await expect(page.getByText("git_merge").first()).toBeVisible();
  await expect(page.getByText(title).first()).toBeVisible();
});

test("configures a real agent provider and agent", async ({ page }) => {
  await page.goto("/admin/agents");

  const suffix = Date.now();
  const providerName = `E2E Provider ${suffix}`;
  const agentName = `E2E Agent ${suffix}`;

  await page.getByLabel("Name").first().fill(providerName);
  await page.getByLabel("Base URL").fill("https://api.openai.com/v1");
  await page.getByLabel("Model").fill("gpt-4.1-mini");
  await page.getByLabel("Secret env var").fill("OPENAI_API_KEY");
  await page.getByRole("button", { name: "Create provider" }).click();

  await expect(page.getByRole("cell", { name: providerName })).toBeVisible();

  await page.getByLabel("Provider").selectOption({ label: `${providerName} · gpt-4.1-mini` });
  await page.getByLabel("Name").nth(1).fill(agentName);
  await page.getByLabel("Purpose").fill("Section edit suggestions");
  await page.getByRole("button", { name: "Create agent" }).click();

  await expect(page.getByText(agentName)).toBeVisible();
  await expect(page.getByRole("cell", {
    name: `${providerName} · gpt-4.1-mini`,
  })).toBeVisible();
});

test("manages organizations teams and users", async ({ page }) => {
  await page.goto("/admin/orgs");

  const suffix = Date.now();
  const organizationName = `E2E Org ${suffix}`;
  const teamName = `E2E Team ${suffix}`;
  const userId = `e2e-user-${suffix}`;
  const email = `${userId}@example.test`;
  const userName = `E2E User ${suffix}`;

  await page.getByPlaceholder("Organization name").fill(organizationName);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("cell", { name: organizationName })).toBeVisible();

  await page.getByLabel("Organization").selectOption({ label: organizationName });
  await page.getByLabel("Team name").fill(teamName);
  await page.getByRole("button", { name: "Create team" }).click();
  await expect(page.getByRole("cell", { name: teamName })).toBeVisible();

  await page.getByLabel("User ID").fill(userId);
  await page.getByLabel("Email").fill(email);
  await page.getByPlaceholder("Display name").fill(userName);
  await page.getByLabel("Initial team").selectOption({ label: `${organizationName} · ${teamName}` });
  await page.getByRole("button", { name: "Create user" }).click();

  await expect(page.getByRole("cell", { name: userName })).toBeVisible();
  await expect(page.getByRole("cell", {
    name: `${organizationName} · ${teamName} · member`,
  })).toBeVisible();

  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("cell", { name: "No team" })).toBeVisible();

  await page.locator('select[name="userId"]').selectOption({ label: `${userName} · ${email}` });
  await page.locator('select[name="teamId"]').last().selectOption({ label: `${organizationName} · ${teamName}` });
  await page.getByRole("button", { name: "Assign" }).click();
  await expect(page.getByRole("cell", {
    name: `${organizationName} · ${teamName} · member`,
  })).toBeVisible();
});
