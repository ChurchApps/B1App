import { test, expect, request, type APIRequestContext } from "@playwright/test";
import { DEMO_CHURCH } from "./helpers/fixtures";

// ChurchAppsSupport#1836: website buttons use the church's saved palette, not MUI's default blue.
// The demo palette (Api/tools/selfhost/fixtures/CHU00000001.sql, GST00000001) has no "primary", so Primary falls
// back to its accent #2A6F97, the same value Theme.tsx writes as --primary. SEC00000019 is the Events page section.

const API_BASE = process.env.API_BASE || "http://localhost:8084";

test.describe.serial("Website primary color", () => {
  let ctx: APIRequestContext;
  let auth: { headers: Record<string, string> };
  let elementId: string | undefined;

  test.beforeAll(async () => {
    ctx = await request.newContext();
    const body = await (await ctx.post(`${API_BASE}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = (body.userChurches || []).find((c: { church?: { id?: string } }) => c.church?.id === DEMO_CHURCH.ID) || body.userChurches?.[0];
    auth = { headers: { Authorization: "Bearer " + uc.jwt } };
    const answers = { buttonLinkText: "Plan Your Visit", buttonLinkUrl: "/about", buttonLinkVariant: "contained", buttonLinkColor: "primary" };
    const res = await ctx.post(`${API_BASE}/content/elements`, { ...auth, data: [{ churchId: DEMO_CHURCH.ID, sectionId: "SEC00000019", elementType: "buttonLink", sort: 0, answersJSON: JSON.stringify(answers) }] });
    expect(res.ok()).toBeTruthy();
    elementId = (await res.json())[0]?.id;
    expect(elementId).toBeTruthy();
  });

  test.afterAll(async () => {
    if (elementId) await ctx.delete(`${API_BASE}/content/elements/${elementId}`, auth).catch(() => { });
    await ctx.dispose();
  });

  test("a primary button link takes the palette's primary color", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/events");
    const button = page.getByTestId(`button-link-${elementId}`);
    await expect(button).toBeVisible({ timeout: 30000 });
    await expect(button).toHaveText("Plan Your Visit");
    await expect(button).toHaveCSS("background-color", "rgb(42, 111, 151)");
  });
});
