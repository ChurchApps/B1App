import { test, expect, type Page } from "@playwright/test";
import { mobileSignedInChrome } from "./helpers/mobile";
import { SEED_PEOPLE } from "./helpers/fixtures";

// Any failure of the sign-in request used to read as "signed out": bad reception or an Api hiccup dropped a member
// to the logged-out app. Only the Api rejecting the session may do that.
const LOGIN = "**/membership/users/login";

const savedSession = (page: Page) => page.evaluate(() => new Promise<unknown>((resolve) => {
  const open = indexedDB.open("keyval-store");
  open.onsuccess = () => {
    if (!open.result.objectStoreNames.contains("keyval")) return resolve(undefined);
    const get = open.result.transaction("keyval").objectStore("keyval").get("b1-mobile-session");
    get.onsuccess = () => resolve(get.result);
  };
  open.onerror = () => resolve(undefined);
}));

const signIn = async (page: Page) => {
  await page.goto("/mobile/dashboard");
  await expect(mobileSignedInChrome(page)).toBeVisible({ timeout: 30000 });
  await expect.poll(async () => !!(await savedSession(page)), { timeout: 15000 }).toBe(true);
};

const expectDemo = async (page: Page) => {
  await page.goto("/mobile/me");
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true }).first()).toHaveText(SEED_PEOPLE.DEMO, { timeout: 30000 });
};

test("an Api error on sign-in keeps the member signed in", async ({ page }) => {
  await signIn(page);
  await page.route(LOGIN, (route) => route.fulfill({ status: 500, json: { error: "down" } }));
  await expectDemo(page);
});

test("no connection on sign-in keeps the member signed in", async ({ page }) => {
  await signIn(page);
  await page.route(LOGIN, (route) => route.abort("internetdisconnected"));
  await expectDemo(page);
});

test("a session the Api rejects is signed out and leaves nothing behind", async ({ page }) => {
  await signIn(page);
  await page.route(LOGIN, (route) => route.fulfill({ status: 401, json: { errors: ["Login failed"] } }));
  await page.goto("/mobile/dashboard");
  await expect(mobileSignedInChrome(page)).toHaveCount(0, { timeout: 30000 });
  await expect.poll(() => savedSession(page).catch(() => "navigating")).toBeUndefined();
});

test("signing out with no connection still removes the saved person", async ({ page }) => {
  await signIn(page);
  await page.goto("/mobile/more");
  await page.route(LOGIN, (route) => route.abort("internetdisconnected"));
  await page.locator("main").getByText(/^(Log ?out|Sign out)$/i).first().click();
  // Sign-out navigates, which can interrupt a read.
  await expect.poll(() => savedSession(page).catch(() => "navigating"), { timeout: 15000 }).toBeUndefined();
  await page.goto("/mobile/dashboard");
  await expect(page.locator("main")).toBeVisible({ timeout: 30000 });
  await expect(mobileSignedInChrome(page)).toHaveCount(0);
});

test("the next person on a shared phone never sees the last one", async ({ page, context }) => {
  await signIn(page);
  // Someone else's cookie, without this app having signed the first person out.
  const payload = Buffer.from(JSON.stringify({ id: "USR-SOMEONE-ELSE", exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");
  await context.addCookies([{ name: "jwt", value: `e30.${payload}.x`, url: page.url() }]);
  await page.route(LOGIN, (route) => route.fulfill({ status: 500, json: { error: "down" } }));
  await page.goto("/mobile/me");
  await page.waitForTimeout(3000);
  await expect(page.locator("body")).not.toContainText(SEED_PEOPLE.DEMO);
});
