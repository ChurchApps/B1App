import { test, expect } from "@playwright/test";

// The service worker saves the label files when it installs. The app used to ask for its own at an address the saved
// copy didn't match, so a weak signal opened it on raw names such as "mobile.components.more".
// Browsers only run service workers on https or localhost, so this visits the church at grace.localhost.
const { port } = new URL(process.env.BASE_URL || "http://grace.localtest.me:3301");

test.use({
  baseURL: `http://grace.localhost:${port}`,
  storageState: { cookies: [], origins: [] },
  viewport: { width: 390, height: 844 },
  serviceWorkers: "allow"
});

test("labels come from the saved copy when the network stalls", async ({ page, context }) => {
  await page.goto("/mobile/more");
  const moreTab = page.getByRole("navigation").getByText("More", { exact: true });
  await expect(moreTab).toBeVisible({ timeout: 30000 });
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), { timeout: 45000 }).toBe("activated");

  // Never answered, as on one bar of signal.
  await context.route(/\/locales\/en\.json/, () => { });
  await page.reload();
  await expect(moreTab).toBeVisible();
  await expect(page.locator("body")).not.toContainText("mobile.components.");
});
