import { test, expect } from "@playwright/test";
import { apiCall, contentUrl, getApi } from "./helpers/api";
import { DEMO_CHURCH } from "./helpers/fixtures";

test.describe("Public home page", () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
  });

  test("a malformed hash in the URL does not crash the page", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.stack || e.message));
    await page.goto("/#%E0");
    await expect(page.locator("h1").filter({ hasText: /Welcome.*Grace Community Church/i }).first()).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(1000);
    // Stripe and Google Maps throw on the same hash in their own scripts; only our code matters here.
    expect(errors.filter((m) => /URI/i.test(m) && !/stripe\.com|googleapis\.com/.test(m))).toEqual([]);
  });

  test("renders hero with welcome heading", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.locator("h1").filter({ hasText: /Welcome.*Grace Community Church/i }).first()
    ).toBeVisible();
  });

  test("header shows church name as homepage link", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: /Go to homepage/i })).toContainText(DEMO_CHURCH.NAME);
  });

  test("shows seeded service times", async ({ page }) => {
    await page.goto("/");
    const body = page.locator("body");
    await expect(body).toContainText(/Sunday Services|Service Times/i);
    await expect(body).toContainText(/9:00 & 11:00 AM/);
  });

  test("shows seeded ministries section", async ({ page }) => {
    await page.goto("/");
    const body = page.locator("body");
    await expect(body).toContainText(/Children/i);
    await expect(body).toContainText(/Youth/i);
    await expect(body).toContainText(/Small Groups/i);
  });

  test("shows latest sermons section heading", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("body")).toContainText(/Browse All Sermons/i);
  });

  test("shows pastor section", async ({ page }) => {
    await page.goto("/about");
    await expect(page.locator("body")).toContainText(/Pastor John/i);
  });

  test("shows login link in anonymous header", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: /Login to your account/i })).toBeVisible();
  });

  // Demo data sets Grace's globalStyles.fonts to {"heading": "Poppins", "body": "Inter"}.
  test("applies the church Appearance fonts to page content", async ({ page }) => {
    await page.goto("/");

    const heading = page.getByRole("heading", { name: /Welcome Home to Grace Community Church/i }).first();
    await expect(heading).toBeVisible();
    expect(await heading.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Poppins");

    const paragraph = page.getByText(/Join us this Sunday/i).first();
    await expect(paragraph).toBeVisible();
    expect(await paragraph.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Inter");
  });

  // Issue #1340: sections styled with background: var(--primary) were transparent because the
  // theme never defined --primary. Demo palette accent is #2A6F97 and has no primary key.
  test("palette defines --primary so primary-colored sections get a background", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Welcome Home to Grace Community Church")).toBeVisible({ timeout: 30000 });

    const bg = await page.evaluate(() => {
      const div = document.createElement("div");
      div.className = "section sectionDark";
      div.style.background = "var(--primary)";
      document.querySelector(".page")?.appendChild(div);
      const color = getComputedStyle(div).backgroundColor;
      // React may still be starting up; a leftover element would make it redraw the whole page.
      div.remove();
      return color;
    });
    expect(bg).toBe("rgb(42, 111, 151)");
  });
});

for (const layout of ["headerFooter", "cleanCentered", "embed"]) {
  test(`a public ${layout} page keeps its title and page structure`, async ({ page }) => {
    const api = await getApi("demo", "ContentApi");
    const title = `Layout ${layout}`;
    const url = `/layout-${layout.toLowerCase()}-${Date.now()}`;
    let id: string | undefined;
    try {
      const response = await apiCall(api, "post", contentUrl("/pages"), [{ title, url, layout }]);
      expect(response.ok()).toBe(true);
      id = (await response.json())[0]?.id;
      expect(id).toBeTruthy();

      await page.goto(url);
      await expect(page).toHaveTitle(title + " - " + DEMO_CHURCH.NAME);
      await expect(page.locator("main#main-content > .page")).toHaveCount(1);
      await expect(page.locator("#embeddedLayout > main")).toHaveCount(layout === "embed" ? 1 : 0);
      await expect(page.locator(".MuiCard-root > main")).toHaveCount(layout === "cleanCentered" ? 1 : 0);
      await expect(page.locator("#navbar")).toHaveCount(layout === "headerFooter" ? 1 : 0);
      await expect(page.locator("footer")).toHaveCount(layout === "headerFooter" ? 1 : 0);
    } finally {
      if (id) await apiCall(api, "delete", contentUrl("/pages/" + id));
      await api.request.dispose();
    }
  });
}
