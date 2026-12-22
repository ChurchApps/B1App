import { test, expect, request } from "@playwright/test";
import { SEED_PEOPLE, DEMO_CHURCH } from "./helpers/fixtures";
import { mobileLogoutButton } from "./helpers/mobile";

// setDirectoryVisibility mutates a church-wide setting the other blocks read.
test.describe.configure({ mode: "serial" });

async function setDirectorySetting(keyName: string, value: string) {
  const ctx = await request.newContext();
  const login = await ctx.post((process.env.API_BASE || "http://localhost:8084") + "/membership/users/login", {
    data: { email: "demo@b1.church", password: "password" },
    headers: { "Content-Type": "application/json" }
  });
  if (!login.ok()) throw new Error(`login failed: ${login.status()}`);
  const body = await login.json();
  const uc = (body.userChurches || []).find((c: any) => c.church?.id === DEMO_CHURCH.ID);
  const jwt = uc?.apis?.find((a: any) => a.keyName === "MembershipApi")?.jwt;
  if (!jwt) throw new Error("MembershipApi JWT not present");
  const headers = { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" };
  const settings = await (await ctx.get((process.env.API_BASE || "http://localhost:8084") + "/membership/settings", { headers })).json();
  const setting = (settings || []).find((x: any) => x.keyName === keyName)
    || { churchId: DEMO_CHURCH.ID, public: 1, keyName };
  setting.value = value;
  const res = await ctx.post((process.env.API_BASE || "http://localhost:8084") + "/membership/settings", { headers, data: [setting] });
  if (!res.ok()) throw new Error(`settings save failed: ${res.status()}`);
  await ctx.dispose();
}

const setDirectoryVisibility = (value: string) => setDirectorySetting("directoryVisibility", value);

test.describe("Mobile community", () => {
  test("community page renders Search Members input", async ({ page }) => {
    await page.goto("/mobile/community");
    await expect(mobileLogoutButton(page)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Directory" })).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByRole("textbox", { name: /Search Members/i })
    ).toBeVisible({ timeout: 15000 });
  });

  test("searching for a seeded person returns a result", async ({ page }) => {
    await page.goto("/mobile/community");
    const search = page.getByRole("textbox", { name: /Search Members/i });
    await search.waitFor({ state: "visible", timeout: 15000 });
    await expect(page.locator("main")).toContainText(/Clark|Jackson|Williams|Moore/i, { timeout: 30000 });
    await search.fill("Donald");
    await expect(page.locator("main")).toContainText(/Donald/, { timeout: 15000 });
  });

  test("legacy /mobile/membersSearch slug redirects to /mobile/community", async ({ page }) => {
    await page.goto("/mobile/membersSearch");
    await expect(page).toHaveURL((url) => new URL(url).pathname === "/mobile/community");
    await expect(page.getByRole("textbox", { name: /Search Members/i })).toBeVisible();
  });

  test("tapping a member opens their profile", async ({ page }) => {
    await page.goto("/mobile/community");
    const search = page.getByRole("textbox", { name: /Search Members/i });
    await search.waitFor({ state: "visible", timeout: 15000 });
    await expect(page.locator("main")).toContainText(/Clark|Jackson|Williams|Moore/i, { timeout: 30000 });
    await search.fill("Donald");
    const row = page.locator("main").getByText("Donald").first();
    await row.waitFor({ state: "visible", timeout: 15000 });
    await row.click();
    await expect(page).toHaveURL(/\/mobile\/community\/PER\d+/, { timeout: 15000 });
    await expect(page.locator("body")).toContainText(SEED_PEOPLE.DONALD.split(" ")[0]);
  });

  test("member detail page shows household members", async ({ page }) => {
    // Donald Clark (PER00000080) with spouse Carol (PER00000081).
    await page.goto("/mobile/community/PER00000080");
    await expect(mobileLogoutButton(page)).toBeVisible();
    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1, name: /Donald/ })).toBeVisible({ timeout: 30000 });
    const household = main.getByRole("region", { name: /Household Members/i });
    await expect(household).toContainText(/Carol/);
  });

  test("adult profile shows the Message quick action", async ({ page }) => {
    await page.goto("/mobile/community/PER00000080");
    const main = page.locator("main");
    await expect(main).toContainText(/Donald/, { timeout: 30000 });
    await expect(main.getByRole("button", { name: /Send message/i })).toBeVisible({ timeout: 15000 });
  });

  test("your own profile offers Edit profile instead of messaging, calling or texting yourself", async ({ page }) => {
    await page.goto("/mobile/community/PER00000082");
    const main = page.locator("main");
    await expect(main.getByRole("button", { name: "Edit profile" })).toBeVisible({ timeout: 30000 });
    // The demo user has a mobile phone on file, so Call/Text would show on anyone else's profile.
    await expect(main.getByText("Mobile Phone")).toBeVisible();
    await expect(main.getByRole("button", { name: /Send message/i })).toHaveCount(0);
    await expect(main.getByRole("link", { name: "Call" })).toHaveCount(0);
    await expect(main.getByRole("link", { name: /Send text message/i })).toHaveCount(0);
  });

  test("minor profile hides the Message quick action", async ({ page }) => {
    // Noah Davis (PER00000030, b. 2020) is under the default-18 messaging minimum age.
    await page.goto("/mobile/community/PER00000030");
    const main = page.locator("main");
    await expect(main).toContainText(/Noah/, { timeout: 30000 });
    // Call/text/email actions may also be absent (data-gated); the adult test above guards against a false pass.
    await expect(main.getByRole("button", { name: /Send message/i })).toHaveCount(0);
  });

  test("Show in Directory of Staff hides the directory from a member", async ({ browser }) => {
    await setDirectoryVisibility("Staff");
    // demo@b1.church can view people, so the gate is checked as volunteer@b1.church, a plain member.
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    try {
      await page.goto("/mobile/login");
      await page.locator('input[type="email"]').first().fill("volunteer@b1.church");
      await page.locator('input[type="password"]').first().fill("password");
      await page.locator('button[type="submit"]').first().click();
      await page.waitForURL(/\/mobile\/dashboard/, { timeout: 30000 });
      await page.goto("/mobile/community");
      await expect(page.getByText("Members Only")).toBeVisible({ timeout: 30000 });
      await expect(page.getByRole("textbox", { name: /Search Members/i })).toHaveCount(0);
    } finally {
      await context.close();
      await setDirectoryVisibility("Members");
    }
  });

  test("an admin sees the mobile directory when Show in Directory is Staff", async ({ page }) => {
    // demo@b1.church is a Domain Admin whose own status is Member; People View lets them past the Staff tier.
    await setDirectoryVisibility("Staff");
    try {
      await page.goto("/mobile/community");
      await expect(page.getByRole("textbox", { name: /Search Members/i })).toBeVisible({ timeout: 30000 });
      await expect(page.locator("main")).toContainText(/Donald/, { timeout: 30000 });
      await expect(page.getByText("Members Only")).toHaveCount(0);
    } finally {
      await setDirectoryVisibility("Members");
    }
  });

  test("Show in Directory of Members keeps the directory open to a member", async ({ page }) => {
    await setDirectoryVisibility("Members");
    await page.goto("/mobile/community");
    await expect(page.getByRole("textbox", { name: /Search Members/i })).toBeVisible({ timeout: 30000 });
  });
});

// ChurchAppsSupport#1858: one entry per family, with links to a person unchanged.
test.describe("Directory by household", () => {
  const CLARKS = /Clark, Donald & Carol/;

  test("switching to Households finds a family by a member's name, opens it, and Back keeps the list", async ({ page }) => {
    await page.goto("/mobile/community");
    const main = page.locator("main");
    await main.getByRole("button", { name: "Households" }).click();
    await expect(page).toHaveURL(/list=households/);
    await page.getByRole("textbox", { name: /Search Members/i }).fill("Carol");
    await main.getByRole("link", { name: CLARKS }).click();
    await expect(main.getByRole("heading", { level: 1, name: CLARKS })).toBeVisible({ timeout: 15000 });
    await main.getByRole("link", { name: /^Carol Clark/ }).click();
    await expect(page).toHaveURL(/\/mobile\/community\/PER00000081/);
    await expect(page.locator("main").getByRole("heading", { level: 1, name: /Carol/ })).toBeVisible({ timeout: 15000 });
    await page.goBack();
    await expect(page.locator("main").getByRole("heading", { level: 1, name: CLARKS })).toBeVisible({ timeout: 15000 });
    await page.goBack();
    await expect(page.locator("main").getByRole("button", { name: "Households" })).toHaveAttribute("aria-pressed", "true");
  });

  test("a church that opens to Households still opens a person's link on that person", async ({ page }) => {
    await setDirectorySetting("directoryDefaultView", "households");
    try {
      await page.goto("/mobile/community/PER00000080");
      await expect(page.locator("main").getByRole("heading", { level: 1, name: "Donald Clark" })).toBeVisible({ timeout: 30000 });
      await page.goto("/mobile/community");
      await expect(page.locator("main").getByRole("link", { name: CLARKS })).toBeVisible({ timeout: 30000 });
      await page.locator("main").getByRole("button", { name: "People" }).click();
      await expect(page.locator("main").getByRole("link", { name: /^Donald Clark/ })).toBeVisible({ timeout: 15000 });
    } finally {
      await setDirectorySetting("directoryDefaultView", "people");
    }
  });
});

// ChurchAppsSupport#1680: an admin can turn off private messages for one person (People > Personal Details
// > "Disable private messages"). The Api then reports allowDirectMessages=false and refuses a new thread.
async function setPrivateMessagesDisabled(personId: string, disabled: boolean) {
  const api = process.env.API_BASE || "http://localhost:8084";
  const ctx = await request.newContext();
  const login = await ctx.post(api + "/membership/users/login", {
    data: { email: "demo@b1.church", password: "password" },
    headers: { "Content-Type": "application/json" }
  });
  if (!login.ok()) throw new Error(`login failed: ${login.status()}`);
  const body = await login.json();
  const uc = (body.userChurches || []).find((c: { church?: { id?: string } }) => c.church?.id === DEMO_CHURCH.ID);
  const jwt = uc?.apis?.find((a: { keyName?: string; jwt?: string }) => a.keyName === "MembershipApi")?.jwt;
  if (!jwt) throw new Error("MembershipApi JWT not present");
  const headers = { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" };
  const person = await (await ctx.get(`${api}/membership/people/${personId}`, { headers })).json();
  person.disablePrivateMessages = disabled;
  const res = await ctx.post(api + "/membership/people/", { headers, data: [person] });
  if (!res.ok()) throw new Error(`person save failed: ${res.status()}`);
  await ctx.dispose();
}

test.describe("Private messages turned off for one person", () => {
  // Carol Clark: adult seed person with no private thread with the demo user, so a new thread is what gets blocked.
  // Each state is checked from a fresh test context: the mobile shell persists its query cache across reloads.
  const CAROL = "PER00000081";

  test.afterEach(async () => {
    await setPrivateMessagesDisabled(CAROL, false);
  });

  test("their profile hides the Message quick action", async ({ page }) => {
    await setPrivateMessagesDisabled(CAROL, true);
    await page.goto(`/mobile/community/${CAROL}`);
    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1, name: /Carol/ })).toBeVisible({ timeout: 30000 });
    await expect(main.getByRole("button", { name: /Send message/i })).toHaveCount(0);
  });

  test("turning the switch back on brings the Message quick action back", async ({ page }) => {
    await setPrivateMessagesDisabled(CAROL, false);
    await page.goto(`/mobile/community/${CAROL}`);
    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1, name: /Carol/ })).toBeVisible({ timeout: 30000 });
    await expect(main.getByRole("button", { name: /Send message/i })).toBeVisible({ timeout: 15000 });
  });

  test("a thread opened before the switch says why the message was not sent", async ({ page }) => {
    await page.goto(`/mobile/messages/${CAROL}`);
    const composer = page.getByPlaceholder(/Type a message/i);
    await expect(composer).toBeVisible({ timeout: 30000 });

    await setPrivateMessagesDisabled(CAROL, true);
    await composer.fill(`hello ${Date.now()}`);
    await page.getByRole("button", { name: /^Send$/i }).click();
    await expect(page.getByText("Private messages are turned off for this person.")).toBeVisible({ timeout: 15000 });
  });
});

// ChurchAppsSupport#1742: the app never lists Inactive or Deceased people, even to staff with View People.
test.describe("Inactive and deceased people in the directory", () => {
  const API = process.env.API_BASE || "http://localhost:8084";
  const last = "Zzinactive" + Date.now().toString().slice(-6);
  const ids: string[] = [];
  let headers: Record<string, string>;

  test.beforeAll(async () => {
    const ctx = await request.newContext();
    const body = await (await ctx.post(`${API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const churches: { church?: { id?: string }; apis?: { keyName: string; jwt: string }[] }[] = body.userChurches || [];
    const jwt = churches.find((c) => c.church?.id === DEMO_CHURCH.ID)?.apis?.find((a) => a.keyName === "MembershipApi")?.jwt;
    headers = { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" };
    for (const [first, membershipStatus] of [["Zara", "Member"], ["Zacchaeus", "Inactive"], ["Zebedee", "Deceased"]]) {
      const [p] = await (await ctx.post(`${API}/membership/people`, { headers, data: [{ name: { first, last }, contactInfo: {}, membershipStatus }] })).json();
      ids.push(p.id);
    }
    await ctx.dispose();
  });

  test.afterAll(async () => {
    const ctx = await request.newContext();
    for (const id of ids) await ctx.delete(`${API}/membership/people/${id}`, { headers }).catch(() => { });
    await ctx.dispose();
  });

  test("an admin's directory leaves out Inactive and Deceased people, in the list, the search and the count", async ({ page }) => {
    const ctx = await request.newContext();
    const everyone: { id: string; membershipStatus?: string }[] = await (await ctx.get(`${API}/membership/people`, { headers })).json();
    await ctx.dispose();
    const activeCount = new Set(everyone.filter((p) => !["Inactive", "Deceased"].includes(p.membershipStatus || "")).map((p) => p.id)).size;

    await page.goto("/mobile/community");
    const main = page.locator("main");
    await expect(main).toContainText(`${activeCount} people`, { timeout: 30000 });
    const search = page.getByRole("textbox", { name: /Search Members/i });
    await search.fill(last);
    await expect(main).toContainText(`Zara ${last}`, { timeout: 15000 });
    await expect(main.getByText(`Zacchaeus ${last}`)).toHaveCount(0);
    await expect(main.getByText(`Zebedee ${last}`)).toHaveCount(0);
  });
});
