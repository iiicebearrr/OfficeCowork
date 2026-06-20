import { expect, test } from "playwright/test";

test("opens the demo workbench", async ({ page }) => {
  await page.goto("/documents/demo/workbench");

  await expect(page.getByText("Document Outline")).toBeVisible();
  await expect(page.getByLabel("Markdown section editor")).toBeVisible();
  await expect(page.getByText("OnlyOffice Preview")).toBeVisible();
  await expect(page.getByText("Branch: draft").first()).toBeVisible();
  await expect(page.getByText("Save: current")).toBeVisible();

  await page.getByRole("button", { name: /commit checkpoint/i }).click();

  await expect(page.getByText("Save: error")).toBeVisible();
  await expect(page.getByText(/Save error: Document (branch|manifest) not found|Save error: Section not found/)).toBeVisible();
});
