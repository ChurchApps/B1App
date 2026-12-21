import { test, expect, request, type APIRequestContext } from "@playwright/test";
import { DEMO_CHURCH } from "./helpers/fixtures";

// ChurchAppsSupport#1850: a site made from a template (here Hearth) carries Custom CSS that colors the menu on any
// page holding that template's sections. Colors saved in Appearance > Navigation must still win there.
// PAG00000004 is the demo Events page (/events); the added section takes the template's "wc-hearth" class.

const API_BASE = process.env.API_BASE || "http://localhost:8084";
const HEARTH_NAV_CSS = `
body:has(.section.wc-hearth) #navbar,.nav-hearth{background:#fffbf2!important;color:var(--dark)!important;box-shadow:none!important;border-bottom:1px solid #81818133;}
body:has(.section.wc-hearth) #navbar :is(a,#nav-menu,#headerLogo,#loginButton,#loginIcon),.nav-hearth span{color:var(--dark)!important}
`;

test.describe.serial("Navigation colors on template pages", () => {
  let ctx: APIRequestContext;
  let auth: { headers: Record<string, string> };
  let original: Record<string, unknown>;
  let sectionId: string | undefined;

  test.beforeAll(async () => {
    ctx = await request.newContext();
    const body = await (await ctx.post(`${API_BASE}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = (body.userChurches || []).find((c: { church?: { id?: string } }) => c.church?.id === DEMO_CHURCH.ID) || body.userChurches?.[0];
    auth = { headers: { Authorization: "Bearer " + uc.jwt } };
    original = await (await ctx.get(`${API_BASE}/content/globalStyles`, auth)).json();
    const styles = {
      ...original,
      customCss: (original.customCss || "") + HEARTH_NAV_CSS,
      navStyles: JSON.stringify({ solid: { backgroundColor: "#74311d", linkColor: "#fffbf2", activeColor: "#f7e7d4" } })
    };
    expect((await ctx.post(`${API_BASE}/content/globalStyles`, { ...auth, data: [styles] })).ok()).toBeTruthy();
    const section = { churchId: DEMO_CHURCH.ID, pageId: "PAG00000004", zone: "main", sort: 99, background: "#FFFFFF", textColor: "dark", answersJSON: JSON.stringify({ cssClass: "wc-hearth wc-details" }) };
    const res = await ctx.post(`${API_BASE}/content/sections`, { ...auth, data: [section] });
    expect(res.ok()).toBeTruthy();
    sectionId = (await res.json())[0]?.id;
    expect(sectionId).toBeTruthy();
  });

  test.afterAll(async () => {
    if (sectionId) await ctx.delete(`${API_BASE}/content/sections/${sectionId}`, auth).catch(() => { });
    await ctx.post(`${API_BASE}/content/globalStyles`, { ...auth, data: [{ ...original, navStyles: original.navStyles ?? null }] }).catch(() => { });
    await ctx.dispose();
  });

  test("saved menu background and link colors beat the template's menu colors", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/events");
    await expect(page.locator(".section.wc-hearth")).toHaveCount(1, { timeout: 30000 });
    const navbar = page.locator("#navbar");
    await expect(navbar).not.toHaveClass(/transparent/);
    await expect(navbar).toHaveCSS("background-color", "rgb(116, 49, 29)");
    await expect(page.locator("#navbar #loginButton")).toHaveCSS("color", "rgb(255, 251, 242)");
  });
});
