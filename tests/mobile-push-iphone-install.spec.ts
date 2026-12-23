import { test, expect, type Page } from "@playwright/test";

// Safari on an iPhone has no push support in a browser tab, only in the installed app, so the "install to get
// notifications" prompt written for it never showed.
const iphone = (os: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1`;
const INSTALL_TITLE = "Install app to enable notifications";

const openTab = async (page: Page, path: string) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, "PushManager");
    Reflect.deleteProperty(window, "Notification");
  });
  await page.route("**/webpush/publicKey", (route) => route.fulfill({ json: { publicKey: "BPtest", enabled: true } }));
  await page.goto(path);
};

test.describe("iPhone Safari tab", () => {
  test.use({ userAgent: iphone("18_1") });

  test("Home asks the member to install the app for notifications", async ({ page }) => {
    await openTab(page, "/mobile/dashboard");
    await expect(page.getByText(INSTALL_TITLE)).toBeVisible({ timeout: 30000 });
    await page.getByRole("button", { name: "Install App" }).click();
    await expect(page).toHaveURL(/\/mobile\/install/);
  });

  test("Notifications explains it too", async ({ page }) => {
    await openTab(page, "/mobile/notifications");
    await expect(page.getByText("Install this app to finish notification setup on this device")).toBeVisible({ timeout: 30000 });
  });
});

test.describe("an iPhone too old for push", () => {
  test.use({ userAgent: iphone("15_6") });

  test("is not promised notifications", async ({ page }) => {
    await openTab(page, "/mobile/dashboard");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(INSTALL_TITLE)).toHaveCount(0);
  });
});
