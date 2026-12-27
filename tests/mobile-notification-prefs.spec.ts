import { test, expect, type Page, type Locator } from "@playwright/test";
import { mobileLogoutButton } from "./helpers/mobile";

// Taxonomy in Api/src/modules/messaging/helpers/NotificationCategoryHelper.ts (all tier 1).
// Category rows paint after GET /my; anchor on known category before interacting.
// Each category row carries one checkbox chip per channel, named "<Category> <Channel>".
async function gotoPrefs(page: Page) {
  await page.goto("/mobile/notificationPrefs");
  await expect(mobileLogoutButton(page)).toBeVisible();
  const main = page.locator("main");
  await expect(main.getByText("Church Announcements", { exact: true })).toBeVisible({ timeout: 30000 });
  return main;
}

function categoryRow(main: Locator, displayName: string): Locator {
  return main.getByTestId("notification-category").filter({ hasText: displayName });
}

// These tests save the same member's preferences, so they run in order.
test.describe.configure({ mode: "default" });

test.describe("Mobile notification preferences", () => {
  test("entry card on the notifications page opens the prefs screen", async ({ page }) => {
    await page.goto("/mobile/notifications");
    await expect(mobileLogoutButton(page)).toBeVisible();
    const main = page.locator("main");
    const entry = main.getByText("Notification Preferences", { exact: true });
    await entry.waitFor({ state: "visible", timeout: 15000 });
    await entry.click();
    await page.waitForURL((url) => url.pathname.includes("/mobile/notificationPrefs"), { timeout: 30000 });
    await expect(main.getByText("Church Announcements", { exact: true })).toBeVisible({ timeout: 30000 });
  });

  test("prefs screen renders delivery controls and the category rows", async ({ page }) => {
    const main = await gotoPrefs(page);
    await expect(main.getByRole("heading", { name: "Delivery", exact: true })).toBeVisible();
    await expect(main.getByText("Mute all notifications", { exact: true })).toBeVisible();
    await expect(main.getByText("Push notifications", { exact: true })).toBeVisible();
    await expect(main.getByText("Quiet Hours", { exact: true })).toBeVisible();
    await expect(main.getByText("Notification Categories", { exact: true })).toBeVisible();
    // Email-frequency Select uses labelId="email-freq-label".
    await expect(main.getByLabel("Email frequency")).toBeVisible();
    await expect(main.getByRole("checkbox", { name: "Church Announcements Push" })).toBeVisible();
    await expect(main.getByRole("checkbox", { name: "Church Announcements Email" })).toBeVisible();
    await expect(main.getByRole("checkbox", { name: "Church Announcements In-App" })).toBeVisible();
    await expect(main.getByText("Tasks & Follow-Ups", { exact: true })).toBeVisible();
    await expect(main.getByRole("button", { name: "Save Preferences" })).toBeVisible();
  });

  test("no category rows are locked (current taxonomy is all tier-1)", async ({ page }) => {
    const main = await gotoPrefs(page);
    await expect(main.locator('svg[data-testid="LockIcon"]')).toHaveCount(0);
    const row = categoryRow(main, "Tasks & Follow-Ups");
    const boxes = row.getByRole("checkbox");
    const count = await boxes.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      await expect(boxes.nth(i)).toBeEnabled();
    }
  });

  test("time zone is a picker and the daily push cap is offered", async ({ page }) => {
    const main = await gotoPrefs(page);
    await main.getByTestId("notification-prefs-quiet-change").click();
    const tz = page.getByRole("dialog").getByRole("combobox", { name: "Time zone" });
    await expect(tz).toBeVisible();
    // Prefilled with an IANA zone: the saved one, else the device's (UTC on a UTC machine).
    await expect(tz).toHaveText(/^(UTC|[A-Za-z_]+\/[A-Za-z0-9_/+-]+)$/);
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await expect(main.getByRole("combobox", { name: "Push notifications per day" })).toHaveText("No limit");
  });

  test("Save stays disabled until something changes, and Discard reverts it", async ({ page }) => {
    const main = await gotoPrefs(page);
    const save = main.getByRole("button", { name: "Save Preferences" });
    await expect(save).toBeDisabled();

    const box = main.getByRole("checkbox", { name: "Church Announcements Push" });
    const wasChecked = await box.isChecked();
    await box.click();
    await expect(save).toBeEnabled();

    await main.getByRole("button", { name: "Discard" }).click();
    await expect(box).toBeChecked({ checked: wasChecked });
    await expect(save).toBeDisabled();
  });

  test("members can turn on text reminders, with a Text chip for reminder categories", async ({ page }) => {
    // The demo texting provider is seeded disabled, which hides the Text options.
    await page.route("**/messaging/texting/status", (route) => route.fulfill({ json: { enabled: true } }));
    const main = await gotoPrefs(page);
    await expect(main.getByText("Text messages", { exact: true })).toBeVisible();
    await expect(main.getByRole("checkbox", { name: "Serving & Schedule Text" })).toBeVisible();
    await expect(main.getByRole("checkbox", { name: "Group Chat Text" })).toHaveCount(0); // chat never texts

    const sms = main.getByTestId("notification-prefs-allow-sms").locator("input");
    await expect(sms).not.toBeChecked();
    await sms.check();
    const saved = page.waitForResponse((r) => r.url().includes("/notificationpreferences") && r.request().method() === "POST", { timeout: 15000 });
    await main.getByRole("button", { name: "Save Preferences" }).click();
    const body = await (await saved).json();
    expect(Boolean(body.allowSms)).toBe(true);
    await expect(page.getByText("Preferences saved.")).toBeVisible({ timeout: 15000 });

    // Put it back so other specs see the default.
    await sms.uncheck();
    const restored = page.waitForResponse((r) => r.url().includes("/notificationpreferences") && r.request().method() === "POST", { timeout: 15000 });
    await main.getByRole("button", { name: "Save Preferences" }).click();
    expect(Boolean((await (await restored).json()).allowSms)).toBe(false);
  });

  test("a church that texts over WhatsApp says so", async ({ page }) => {
    await page.route("**/messaging/texting/status", (route) => route.fulfill({ json: { enabled: true, channel: "whatsapp" } }));
    const main = await gotoPrefs(page);
    await expect(main.getByText("WhatsApp messages", { exact: true })).toBeVisible();
    await expect(main.getByText("Text messages", { exact: true })).toHaveCount(0);
    await expect(main.getByRole("checkbox", { name: "Serving & Schedule WhatsApp" })).toBeVisible();
  });

  // Mutating test; reset-demo wipes changes.
  test.describe.serial("save round-trips category and global changes", () => {
    test("turning off Church Announcements email + email frequency persists after reload", async ({ page }) => {
      const main = await gotoPrefs(page);

      const annEmail = main.getByRole("checkbox", { name: "Church Announcements Email" });
      await expect(annEmail).toBeEnabled();
      await expect(annEmail).toBeChecked();
      await annEmail.uncheck();
      await expect(annEmail).not.toBeChecked();

      const freq = main.getByLabel("Email frequency");
      await freq.click();
      await page.getByRole("option", { name: "Daily digest" }).click();
      await expect(main.getByLabel("Email frequency")).toContainText("Daily digest");

      await main.getByRole("button", { name: "Save Preferences" }).click();
      await expect(page.getByText("Preferences saved.")).toBeVisible({ timeout: 15000 });

      // IndexedDB caching prevents refetch; clear to force fresh GET /my.
      await page.evaluate(async () => {
        for (const db of await indexedDB.databases()) if (db.name) indexedDB.deleteDatabase(db.name);
      });

      const reloaded = await gotoPrefs(page);
      const annEmail2 = reloaded.getByRole("checkbox", { name: "Church Announcements Email" });
      await expect(annEmail2).not.toBeChecked();
      await expect(reloaded.getByLabel("Email frequency")).toContainText("Daily digest");

      // Put the defaults back so a rerun without a database reset starts from the same state.
      await annEmail2.check();
      await reloaded.getByLabel("Email frequency").click();
      await page.getByRole("option", { name: "Per notification" }).click();
      const restored = page.waitForResponse((r) => r.url().includes("/notificationpreferences") && r.request().method() === "POST", { timeout: 15000 });
      await reloaded.getByRole("button", { name: "Save Preferences" }).click();
      expect((await restored).ok()).toBeTruthy();
    });
  });
});
