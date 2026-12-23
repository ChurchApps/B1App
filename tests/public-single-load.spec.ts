import { test, expect } from "@playwright/test";

// The website used to remount every page when its labels arrived: each request went out twice and typed text was lost.
test.use({ storageState: { cookies: [], origins: [] } });

test("the page the server sent stays in place once the labels load", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  // Remember the server's own heading: a remount swaps in a new one. (Counting requests won't do, dev doubles them.)
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => { Reflect.set(window, "sentHeading", document.querySelector("h1")); });
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(await page.evaluate(() => {
    const sent = Reflect.get(window, "sentHeading") as Element | null;
    return !!sent && sent.isConnected && sent === document.querySelector("h1");
  })).toBe(true);
  // React error 418 and its relatives: the page did not hydrate as the server sent it.
  expect(problems.filter((m) => /hydrat|#4(18|23|25)/i.test(m))).toEqual([]);
});

test("the server sends real labels and the page's language", async ({ page, request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toContain('aria-label="Go to homepage"');
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", /^en/);
});

test("stalled labels don't leave the page unusable", async ({ page }) => {
  let release = () => { };
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/locales/en.json*", async (route) => { await held; await route.continue(); });
  await page.goto("/login", { waitUntil: "commit" });
  // An input keeps its React props only once hydrated.
  await expect.poll(() => page.locator('input[type="email"]').evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps"))), { timeout: 20000 }).toBe(true);
  release();
  await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible({ timeout: 15000 });
});

test.describe("a visitor who reads Spanish", () => {
  test.use({ locale: "es-ES" });

  test("still gets Spanish labels", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Go to homepage" })).toHaveCount(0, { timeout: 15000 });
    await page.goto("/mobile/login");
    await expect(page.locator("html")).toHaveAttribute("lang", "es", { timeout: 15000 });
  });
});
