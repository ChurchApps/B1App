import { test, expect, request, type Page } from "@playwright/test";

const API_BASE = process.env.API_BASE || "http://localhost:8084";
const VBS = "EVT00000015";
test.use({ storageState: { cookies: [], origins: [] } });

const fillGuest = async (page: Page) => {
  const main = page.locator("main");
  const first = main.getByLabel("First Name");
  await expect(async () => {
    await first.fill("Pat");
    await expect(first).toHaveValue("Pat", { timeout: 1000 });
  }).toPass({ timeout: 20000 });
  await main.getByLabel("Last Name").fill("Guest");
  await main.getByLabel("Email").fill(`pat+${Date.now()}@example.com`);
  if (await page.getByTestId("primary-type").count()) {
    await page.getByTestId("primary-type").click();
    await page.getByRole("option", { name: /Chaperone/i }).click();
  }
  await main.getByRole("button", { name: /^Continue$/i }).click();
  await expect(main.getByText("Additional Members")).toBeVisible({ timeout: 10000 });
};

test("a refused pay-later sign-up says why", async ({ page }) => {
  await page.route("**/donate/gateways/**", (route) => route.fulfill({ json: { gateways: [] } }));
  await page.route("**/registrations/register", (route) => route.fulfill({ status: 409, json: { status: "full", error: "Event is full" } }));
  await page.goto(`/register/${VBS}`);
  await fillGuest(page);
  const main = page.locator("main");
  await main.getByRole("button", { name: /Continue/i }).click();
  await main.getByRole("button", { name: /Continue/i }).click();
  await page.getByTestId("reg-pay-later").click();
  await expect(page.getByTestId("reg-pay-later-error")).toContainText("enough spots left");
});

test.describe("capacity counts people", () => {
  let jwt = "";
  let eventId = "";
  const auth = () => ({ headers: { Authorization: "Bearer " + jwt } });

  test.beforeAll(async () => {
    const ctx = await request.newContext();
    const login = await (await ctx.post(`${API_BASE}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    jwt = (login.userChurches.find((c: { church?: { id?: string } }) => c.church?.id === "CHU00000001") || login.userChurches[0]).jwt;
    const groups = await (await ctx.get(`${API_BASE}/membership/groups`, auth())).json();
    const start = new Date(Date.now() + 30 * 86400000);
    const res = await ctx.post(`${API_BASE}/content/events`, { ...auth(), data: [{ groupId: groups[0].id, title: "Small Retreat", start, end: new Date(start.getTime() + 3600000), visibility: "public", registrationEnabled: true, capacity: 3 }] });
    expect(res.ok()).toBeTruthy();
    eventId = (await res.json())[0].id;
    await ctx.dispose();
  });

  test.afterAll(async () => {
    const ctx = await request.newContext();
    if (eventId) await ctx.delete(`${API_BASE}/content/events/${eventId}`, auth()).catch(() => { });
    await ctx.dispose();
  });

  test("a group bigger than the spots left can't go on", async ({ page }) => {
    await page.route("**/registrations/event/*/count**", (route) => route.fulfill({ json: { count: 2 } }));
    await page.goto(`/register/${eventId}`);
    await fillGuest(page);
    const main = page.locator("main");
    await expect(page.getByTestId("spots-notice")).toContainText("1");
    await main.getByRole("button", { name: /Add/i }).first().click();
    await main.getByLabel("First Name").last().fill("Sam");
    await main.getByLabel("Last Name").last().fill("Guest");
    await expect(page.getByTestId("spots-notice")).toHaveRole("alert");
    await main.getByRole("button", { name: /^(Continue|Register|Complete)/i }).last().click();
    await expect(main.getByText("Additional Members")).toBeVisible();
    await expect(main.getByRole("alert")).toHaveCount(2);
  });
});

test.describe("the app", () => {
  test.use({ storageState: "tests/.auth-state.json" });

  test("shows prices in the church's currency", async ({ page }) => {
    await page.route(new RegExp(`/content/events/.*${VBS}`), async (route) => {
      const response = await route.fetch();
      const event = await response.json();
      await route.fulfill({ response, json: { ...event, currency: "gbp" } });
    });
    await page.goto(`/mobile/register/${VBS}`);
    const main = page.locator("main");
    await main.getByTestId("primary-type").first().click({ timeout: 30000 });
    await expect(page.getByRole("option", { name: /£/ }).first()).toBeVisible();
    await expect(page.getByRole("option", { name: /\$/ })).toHaveCount(0);
  });
});
