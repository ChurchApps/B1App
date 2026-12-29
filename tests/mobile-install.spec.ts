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

  test.describe("on an iPhone", () => {
    test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1" });

    // Safari's default layout keeps Share inside the menu by the web address; the other layouts show it in the toolbar.
    test("the steps cover Share in the toolbar and in the menu", async ({ page }) => {
      await page.goto("/mobile/install");
      await expect(page.getByText("the square with the upward arrow")).toBeVisible({ timeout: 30000 });
      await expect(page.getByText("menu button next to the web address")).toBeVisible();
      await expect(page.getByText("View More")).toBeVisible();
      await expect(page.locator("main")).not.toContainText(/[[\]]|mobile\.install\./);
    });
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
