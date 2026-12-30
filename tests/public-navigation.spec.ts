import { test, expect, type Locator } from "@playwright/test";
import { SEED_NAV_LINKS, DEMO_CHURCH } from "./helpers/fixtures";
import { apiCall, contentUrl, getApi, type ApiHandle } from "./helpers/api";

// Two tests hide the seeded footer block to show the default footer, so this file runs one test at a time.
test.describe.configure({ mode: "default" });

test.describe("Public navigation", () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
  });

  test("anonymous user sees seeded nav links in header", async ({ page }) => {
    await page.goto("/");
    const navbar = page.locator("#navbar");
    await navbar.waitFor({ state: "visible", timeout: 15000 });
    await expect(navbar).toContainText(SEED_NAV_LINKS.HOME.text);
    await expect(navbar).toContainText(SEED_NAV_LINKS.SERMONS.text);
    await expect(navbar).toContainText(SEED_NAV_LINKS.GIVE.text);
  });

  test("clicking Sermons nav link navigates to /sermons", async ({ page }) => {
    await page.goto("/");
    const sermonsLink = page
      .locator(`#navbar a[href="${SEED_NAV_LINKS.SERMONS.url}"]`)
      .first();
    await sermonsLink.waitFor({ state: "visible", timeout: 15000 });
    await sermonsLink.click();
    await expect(page).toHaveURL(/\/sermons/);
  });

  test("login chip links to /login", async ({ page }) => {
    await page.goto("/");
    const loginChip = page.locator('[data-testid="login-chip"]');
    await expect(loginChip).toBeVisible();
    const href = await loginChip.getAttribute("href");
    expect(href).toContain("/login");
  });

  test("mobile viewport shows hamburger menu button", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await expect(page.locator('[data-testid="mobile-menu-button"]')).toBeVisible({ timeout: 15000 });
  });

  test("navbar solid-state background falls back to white when navStyles is unset", async ({ page }) => {
    await page.goto("/sermons");
    const navbar = page.locator("#navbar");
    await navbar.waitFor({ state: "visible", timeout: 15000 });
    await expect(navbar).not.toHaveClass(/transparent/);
    await expect(navbar).toHaveCSS("background-color", "rgb(255, 255, 255)");
  });

  test("navStyles override applies to live nav rendering", async ({ page, request }) => {
    const API_BASE = process.env.API_BASE || "http://localhost:8084";
    const loginRes = await request.post(`${API_BASE}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } });
    const loginBody = await loginRes.json();
    const grace = loginBody.userChurches.find((uc: any) => uc.church.id === "CHU00000001");
    const contentJwt = grace.apis.find((a: any) => a.keyName === "ContentApi").jwt;
    const authHeaders = { Authorization: `Bearer ${contentJwt}` };

    const existing = await request.get(`${API_BASE}/content/globalStyles`, { headers: authHeaders });
    const original = (await existing.json()) as any;

    const override = {
      ...original,
      navStyles: JSON.stringify({
        solid: { backgroundColor: "#123456", linkColor: "#abcdef", linkHoverColor: "#abcdef", activeColor: "#abcdef" },
        transparent: { linkColor: null, linkHoverColor: null, activeColor: null }
      })
    };

    try {
      const saveRes = await request.post(`${API_BASE}/content/globalStyles`, {
        data: [override],
        headers: { ...authHeaders, "Content-Type": "application/json" }
      });
      expect(saveRes.ok()).toBeTruthy();

      await page.goto("/sermons");
      const navbar = page.locator("#navbar");
      await navbar.waitFor({ state: "visible", timeout: 15000 });
      await expect(navbar).toHaveCSS("background-color", "rgb(18, 52, 86)");
    } finally {
      const restored = { ...original, navStyles: original.navStyles ?? null };
      await request.post(`${API_BASE}/content/globalStyles`, {
        data: [restored],
        headers: { ...authHeaders, "Content-Type": "application/json" }
      });
    }
  });

  test("footer falls back to logo, address, and nav links when no footer block is configured", async ({ page, request }) => {
    const API_BASE = process.env.API_BASE || "http://localhost:8084";
    const loginRes = await request.post(`${API_BASE}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } });
    const loginBody = await loginRes.json();
    const grace = loginBody.userChurches.find((uc: any) => uc.church.id === DEMO_CHURCH.ID);
    const contentJwt = grace.apis.find((a: any) => a.keyName === "ContentApi").jwt;
    const authHeaders = { Authorization: `Bearer ${contentJwt}` };

    const blockRes = await request.get(`${API_BASE}/content/blocks/BLK00000002`, { headers: authHeaders });
    const originalBlock = await blockRes.json();

    try {
      const hidden = { ...originalBlock, blockType: "footerBlockHiddenForTest" };
      const saveRes = await request.post(`${API_BASE}/content/blocks`, { data: [hidden], headers: { ...authHeaders, "Content-Type": "application/json" } });
      expect(saveRes.ok()).toBeTruthy();

      await page.goto("/");
      const footer = page.locator("footer");
      await expect(footer).toContainText(DEMO_CHURCH.NAME);
      await expect(footer.getByRole("link", { name: SEED_NAV_LINKS.GIVE.text })).toBeVisible();
      await expect(footer.getByRole("link", { name: SEED_NAV_LINKS.SERMONS.text })).toBeVisible();
    } finally {
      const restoreRes = await request.post(`${API_BASE}/content/blocks`, { data: [originalBlock], headers: { ...authHeaders, "Content-Type": "application/json" } });
      expect(restoreRes.ok()).toBeTruthy();
    }
  });
});

// A member app tab can show a page of the church's website in a frame.
test.describe("Links to another site on a website page", () => {
  const EXTERNAL = "https://www.youtube.com/";
  let api: ApiHandle;
  let linkId: string;
  let footerBlock: Record<string, unknown>;

  test.beforeAll(async () => {
    api = await getApi("demo", "ContentApi");
    footerBlock = await (await apiCall(api, "get", contentUrl("/blocks/BLK00000002"))).json();
    const hidden = await apiCall(api, "post", contentUrl("/blocks"), [{ ...footerBlock, blockType: "footerBlockHiddenForTest" }]);
    expect(hidden.ok()).toBeTruthy();
    const saved = await apiCall(api, "post", contentUrl("/links"), [{ churchId: DEMO_CHURCH.ID, category: "website", linkType: "url", text: "E2E Videos", url: EXTERNAL, sort: 90, visibility: "everyone" }]);
    expect(saved.ok()).toBeTruthy();
    linkId = (await saved.json())[0].id;
  });

  test.afterAll(async () => {
    if (linkId) await apiCall(api, "delete", contentUrl(`/links/${linkId}`));
    if (footerBlock) await apiCall(api, "post", contentUrl("/blocks"), [footerBlock]);
    await api.request.dispose();
  });

  test.beforeEach(async ({ context }) => {
    // YouTube refuses to be framed; answer for it so the test needs no internet.
    await context.route(EXTERNAL + "**", (route) => route.fulfill({ contentType: "text/html", headers: { "X-Frame-Options": "SAMEORIGIN" }, body: "<h1>Another site</h1>" }));
  });

  // An element has its React props only once hydrated.
  const hydrated = (link: Locator) => expect.poll(() => link.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps"))), { timeout: 20000 }).toBe(true);

  for (const place of ["footer", "#navbar"]) {
    test(`opens in a new tab from the ${place} when the page is shown in the member app`, async ({ page }) => {
      await page.goto("/mobile/page?id=/sermons&title=Website");
      const site = page.frameLocator('iframe[title="Website"]');
      const link = site.locator(place).getByRole("link", { name: "E2E Videos" });
      await expect(link).toBeVisible({ timeout: 30000 });
      await hydrated(link);

      const popup = page.waitForEvent("popup", { timeout: 15000 });
      await link.click();
      await expect((await popup).getByRole("heading", { name: "Another site" })).toBeVisible();
      await expect(link).toBeVisible();
    });
  }

  test("stays in the frame for the church's own pages", async ({ page }) => {
    await page.goto("/mobile/page?id=/sermons&title=Website");
    const site = page.frameLocator('iframe[title="Website"]');
    const link = site.locator("footer").getByRole("link", { name: SEED_NAV_LINKS.ABOUT.text, exact: true });
    await expect(link).toBeVisible({ timeout: 30000 });
    await hydrated(link);
    await link.click();
    await expect(site.locator("body")).toContainText(/Pastor John/i, { timeout: 30000 });
    expect(page.context().pages()).toHaveLength(1);
  });

  test("opens in the same tab when the website is open in the browser", async ({ page }) => {
    await page.goto("/sermons");
    const link = page.locator("footer").getByRole("link", { name: "E2E Videos" });
    await expect(link).toBeVisible({ timeout: 30000 });
    await hydrated(link);
    await link.click();
    await expect(page).toHaveURL(EXTERNAL);
    expect(page.context().pages()).toHaveLength(1);
  });
});
