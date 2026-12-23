import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";

const dutch = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/locales/nl.json"), "utf8")).mobile.install;

// The desktop install page must render its mobile.install.* labels, not raw keys
// such as "mobile.install.desktopTitle" or "mobile.install.title".
test.describe("Mobile install page", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("desktop install page shows translated text, not raw keys", async ({ page }) => {
    await page.goto("/mobile/install");
    await expect(page.getByText("Scan with your phone camera")).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole("heading", { name: "Install on your phone" })).toBeVisible();
    await expect(page.locator("body")).not.toContainText("mobile.install.");
  });

  test.describe("in Dutch", () => {
    test.use({ locale: "nl-NL" });

    test("shows the install steps in Dutch", async ({ page }) => {
      await page.goto("/mobile/install");
      await expect(page.getByRole("heading", { name: dutch.desktopTitle })).toBeVisible({ timeout: 30000 });
      await expect(page.getByText(dutch.scanCaption)).toBeVisible();
      await expect(page.locator("body")).not.toContainText("Install on your phone");
    });
  });
});
