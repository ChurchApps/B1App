import { test, expect, request } from "@playwright/test";
import { DEMO_CHURCH } from "./helpers/fixtures";

const API_BASE = process.env.API_BASE || "http://localhost:8084";
const BASE_URL = process.env.BASE_URL || "http://grace.localtest.me:3301";

const ANNOUNCEMENT = {
  text: "Join us for our community Thanksgiving dinner this Sunday after the second service in the fellowship hall",
  linkUrl: "/",
  linkText: "Thanksgiving"
};

// The announcement is a church-wide setting every public page reads.
test.describe.configure({ mode: "serial" });

async function setAnnouncement(value: string) {
  const ctx = await request.newContext();
  const login = await ctx.post(API_BASE + "/membership/users/login", {
    data: { email: "demo@b1.church", password: "password" },
    headers: { "Content-Type": "application/json" }
  });
  if (!login.ok()) throw new Error(`login failed: ${login.status()}`);
  const body = await login.json();
  const uc = (body.userChurches || []).find((c: any) => c.church?.id === DEMO_CHURCH.ID);
  const jwt = uc?.apis?.find((a: any) => a.keyName === "ContentApi")?.jwt;
  if (!jwt) throw new Error("ContentApi JWT not present");
  const headers = { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" };
  const settings = await (await ctx.get(API_BASE + "/content/settings", { headers })).json();
  const setting = (settings || []).find((x: any) => x.keyName === "announcementBanner")
    || { keyName: "announcementBanner", public: 1 };
  setting.value = value;
  const res = await ctx.post(API_BASE + "/content/settings", { headers, data: [setting] });
  if (!res.ok()) throw new Error(`settings save failed: ${res.status()}`);
  await ctx.post(BASE_URL + "/api/revalidate/" + DEMO_CHURCH.SUBDOMAIN);
  await ctx.dispose();
}

test.describe("Website announcement bar on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, storageState: { cookies: [], origins: [] } });

  test.beforeAll(async () => { await setAnnouncement(JSON.stringify(ANNOUNCEMENT)); });
  test.afterAll(async () => { await setAnnouncement(""); });

  test("leaves the menu button uncovered so the menu opens", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".announcement-banner")).toBeVisible();
    const menuButton = page.getByTestId("mobile-menu-button");
    await expect(menuButton).toBeVisible();

    await expect.poll(() => menuButton.evaluate((btn) => {
      const r = btn.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && btn.contains(hit);
    })).toBe(true);

    await menuButton.click();
    await expect(page.locator(".MuiDrawer-paper")).toBeVisible();
  });
});

// ChurchAppsSupport#1825: the "Scroll the text across the bar" option keeps a long announcement on one line.
test.describe("Scrolling announcement bar", () => {
  test.use({ viewport: { width: 390, height: 844 }, storageState: { cookies: [], origins: [] } });

  test.afterAll(async () => { await setAnnouncement(""); });

  const trackAnimation = (page: import("@playwright/test").Page, scope = "") => page.locator(`${scope} .announcement-banner__track`).first().evaluate((el) => {
    const cs = getComputedStyle(el);
    return { name: cs.animationName, state: cs.animationPlayState };
  });
  const barHeight = async (page: import("@playwright/test").Page, scope = "") => (await page.locator(`${scope} .announcement-banner`).first().boundingBox())!.height;

  test("website bar is one line and scrolls, pausing on hover", async ({ page }) => {
    await setAnnouncement(JSON.stringify(ANNOUNCEMENT));
    await page.goto("/");
    await expect(page.locator(".announcement-banner")).toBeVisible();
    const wrappedHeight = await barHeight(page);
    expect(wrappedHeight).toBeGreaterThan(60);

    await setAnnouncement(JSON.stringify({ ...ANNOUNCEMENT, scroll: true }));
    await page.goto("/");
    const bar = page.locator(".announcement-banner--scroll");
    await expect(bar).toBeVisible();
    expect(await barHeight(page)).toBeLessThan(60);
    const running = await trackAnimation(page);
    expect(running.name).not.toBe("none");
    expect(running.state).toBe("running");

    await bar.locator(".announcement-banner__viewport").hover();
    await expect.poll(async () => (await trackAnimation(page)).state).toBe("paused");

    await page.mouse.move(5, 800);
    const menuButton = page.getByTestId("mobile-menu-button");
    await expect(menuButton).toBeVisible();
    await expect.poll(() => menuButton.evaluate((btn) => {
      const r = btn.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && btn.contains(hit);
    })).toBe(true);
  });

  test("stays still and wraps when the device asks for reduced motion", async ({ page }) => {
    await setAnnouncement(JSON.stringify({ ...ANNOUNCEMENT, scroll: true }));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator(".announcement-banner--scroll")).toBeVisible();
    expect((await trackAnimation(page)).name).toBe("none");
    expect(await barHeight(page)).toBeGreaterThan(60);
  });

  test("app Home card is one line and scrolls", async ({ page }) => {
    await setAnnouncement(JSON.stringify({ ...ANNOUNCEMENT, scroll: true }));
    await page.goto("/mobile");
    const card = page.locator('[data-testid="home-announcement-bar"]');
    await expect(card.locator(".announcement-banner--scroll")).toBeVisible({ timeout: 30000 });
    expect(await barHeight(page, '[data-testid="home-announcement-bar"]')).toBeLessThan(60);
    const running = await trackAnimation(page, '[data-testid="home-announcement-bar"]');
    expect(running.name).not.toBe("none");
    expect(running.state).toBe("running");
  });
});
