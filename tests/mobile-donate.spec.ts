import { test, expect, request, type APIRequestContext, type Page } from "@playwright/test";
import { mobileLogoutButton } from "./helpers/mobile";

// These groups change the same church settings, including the statement year.
test.describe.configure({ mode: "default" });

test.describe("Mobile donate", () => {
  test("donate page loads for authenticated user", async ({ page }) => {
    await page.goto("/mobile/donate");
    await expect(mobileLogoutButton(page)).toBeVisible();
    await expect(page).toHaveURL(/\/mobile\/donate/);
  });

  test("legacy /mobile/donation slug routes to donate", async ({ page }) => {
    await page.goto("/mobile/donation");
    await expect(mobileLogoutButton(page)).toBeVisible();
  });

  test("authenticated user sees the giving plate with a link to every former tab", async ({ page }) => {
    await page.goto("/mobile/donate");
    await expect(mobileLogoutButton(page)).toBeVisible();
    const main = page.locator("main");
    await expect(main.getByRole("heading", { name: "Giving", level: 1 })).toBeVisible({ timeout: 15000 });
    await expect(main.getByRole("button", { name: /^Give$/ })).toBeVisible();
    await expect(main.getByRole("link", { name: /All history/i })).toBeVisible();
    await expect(main.getByRole("link", { name: /^Manage$/ }).first()).toBeVisible();
    await expect(main.getByRole("heading", { name: /Recent Activity/i })).toBeVisible();
  });

  test("can open the give and history slices without crashing", async ({ page }) => {
    await page.goto("/mobile/donate");
    const give = page.locator("main").getByRole("button", { name: /^Give$/ });
    await give.waitFor({ state: "visible", timeout: 15000 });
    await give.click();
    await expect(page).toHaveURL(/view=give/);
    await page.getByRole("link", { name: /Back to Giving/i }).click();
    await page.getByRole("link", { name: /All history/i }).click();
    await expect(page).toHaveURL(/view=history/);
    await expect(page.getByRole("group", { name: "Years" })).toBeVisible({ timeout: 15000 });
  });

  test("History slice shows seeded demo-user donations", async ({ page }) => {
    await page.goto("/mobile/donate?view=history");
    const allYears = page.getByRole("group", { name: "Years" }).getByRole("button", { name: "All", exact: true });
    await allYears.waitFor({ state: "visible", timeout: 15000 });
    await allYears.click();
    await expect(page.locator("main")).toContainText(/General Fund/i, { timeout: 15000 });
  });

  test("giving plate shows year-to-date total and a Repeat affordance", async ({ page }) => {
    await page.goto("/mobile/donate");
    const main = page.locator("main");
    await expect(main).toContainText(/Total this year/i, { timeout: 30000 });
    await expect(main.getByRole("button", { name: /Repeat/i })).toBeVisible();
  });
});

// Issue #1315: B1Admin > Settings > Giving limits which years members see and can print, and adds a giving note.
test.describe.serial("Mobile donate member giving settings", () => {
  const MAIN_API = process.env.API_BASE || "http://localhost:8084";
  const APP = process.env.BASE_URL || "http://grace.localtest.me:3301";
  const NOTE = "Refunds are handled by the church office.";
  const year = new Date().getFullYear();

  const saveSettings = async (values: Record<string, string>) => {
    const ctx = await request.newContext();
    const login = await (await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = (login.userChurches || []).find((c: any) => c.church?.id === "CHU00000001");
    const headers = { Authorization: `Bearer ${uc.jwt}` };
    const all = await (await ctx.get(`${MAIN_API}/membership/settings`, { headers })).json();
    const rows = Object.entries(values).map(([keyName, value]) => ({ ...((all as any[]).find(s => s.keyName === keyName) || { churchId: "CHU00000001", keyName }), public: 1, value }));
    const res = await ctx.post(`${MAIN_API}/membership/settings`, { headers, data: rows });
    if (!res.ok()) throw new Error(`settings save failed: ${res.status()}`);
    await ctx.post(`${APP}/api/revalidate/grace`);
    await ctx.dispose();
  };

  test.afterAll(async () => { await saveSettings({ memberGivingYears: "", givingNote: "", logoLight: "" }); });

  test("shows the church's giving note on the giving page and history", async ({ page }) => {
    await saveSettings({ memberGivingYears: "", givingNote: NOTE });
    await page.goto("/mobile/donate");
    await expect(page.getByTestId("giving-note")).toHaveText(NOTE, { timeout: 30000 });
    await page.goto("/mobile/donate?view=history");
    await expect(page.getByTestId("giving-note")).toHaveText(NOTE, { timeout: 30000 });
  });

  test("hides history, totals and statements when the church turns them off", async ({ page }) => {
    await saveSettings({ memberGivingYears: "off", givingNote: "" });
    await page.goto("/mobile/donate");
    const main = page.locator("main");
    await expect(main.getByRole("button", { name: /^Give$/ })).toBeVisible({ timeout: 30000 });
    await expect(main.getByRole("link", { name: /All history/i })).toHaveCount(0);
    await expect(main.getByRole("heading", { name: /Recent Activity/i })).toHaveCount(0);
    await expect(main.getByRole("button", { name: /Print Statement/i })).toHaveCount(0);
  });

  test("stops at the year the church allows, for viewing and printing", async ({ page }) => {
    await saveSettings({ memberGivingYears: String(year - 1), givingNote: "" });
    await page.goto("/mobile/donate?view=history");
    const years = page.getByRole("group", { name: "Years" });
    await expect(years.getByRole("button", { name: String(year - 1), exact: true })).toBeVisible({ timeout: 30000 });
    await expect(years.getByRole("button", { name: String(year), exact: true })).toHaveCount(0);
    await page.goto(`/mobile/donate/print?year=${year}`);
    await expect(page.getByText(/giving statement isn't available/i)).toBeVisible({ timeout: 30000 });
  });

  // Issue #1437: the member's statement carries the admin statement's note and disclaimer, centered with margins.
  test("printed statement has the note, disclaimer and giving note, centered", async ({ page }) => {
    await saveSettings({ memberGivingYears: "", givingNote: NOTE });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => { window.print = () => {}; window.close = () => {}; window.history.back = () => {}; });
    await page.goto(`/mobile/donate/print?year=${year}`);
    const note = page.getByTestId("statement-note");
    await expect(note).toBeVisible({ timeout: 30000 });
    await expect(note).toContainText(`summarizes all contributions received by`);
    await expect(note).toContainText(`during ${year}.`);
    const disclaimer = page.getByTestId("statement-disclaimer");
    await expect(disclaimer).toContainText("No goods or services were provided");
    await expect(page.getByTestId("statement-giving-note")).toHaveText(NOTE);
    const order = await page.evaluate(() => ["statement-note", "statement-disclaimer", "statement-giving-note"]
      .map((id) => document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect().top));
    expect(order[0]).toBeLessThan(order[1]);
    expect(order[1]).toBeLessThan(order[2]);
    const title = page.getByRole("heading", { name: `${year} Annual Giving Statement` });
    await expect(title).toHaveCSS("text-align", "center");
    const box = await title.boundingBox();
    expect(box!.x, "statement has a left margin").toBeGreaterThan(0);
  });

  // Issue #1440: the member's statement shows the church's light-background logo, like the admin statement.
  test("printed statement shows the church logo above the title", async ({ page }) => {
    const logo = `${APP}/images/logo.png`;
    await saveSettings({ memberGivingYears: "", givingNote: "", logoLight: logo });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => { window.print = () => {}; window.close = () => {}; window.history.back = () => {}; });
    await page.goto(`/mobile/donate/print?year=${year}`);
    const img = page.getByTestId("print-church-logo");
    await expect(img).toBeVisible({ timeout: 30000 });
    await expect(img).toHaveAttribute("src", logo);
    const title = page.getByRole("heading", { name: `${year} Annual Giving Statement` });
    expect((await img.boundingBox())!.y).toBeLessThan((await title.boundingBox())!.y);
  });

  test("printed statement has no logo when the church has none", async ({ page }) => {
    await saveSettings({ memberGivingYears: "", givingNote: "", logoLight: "" });
    await page.addInitScript(() => { window.print = () => {}; window.close = () => {}; window.history.back = () => {}; });
    await page.goto(`/mobile/donate/print?year=${year}`);
    await expect(page.getByRole("heading", { name: `${year} Annual Giving Statement` })).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId("print-church-logo")).toHaveCount(0);
  });

  // Issue #1639: the member's statement prints their donor number in the donor block when one is set, and nothing when not.
  const saveDonorNumber = async (donorNumber: string | null) => {
    const ctx = await request.newContext();
    const login = await (await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = (login.userChurches || []).find((c: any) => c.church?.id === "CHU00000001");
    const headers = { Authorization: `Bearer ${uc.jwt}` };
    const person = await (await ctx.get(`${MAIN_API}/membership/people/${uc.person.id}`, { headers })).json();
    const res = await ctx.post(`${MAIN_API}/membership/people`, { headers, data: [{ ...person, donorNumber }] });
    if (!res.ok()) throw new Error(`person save failed: ${res.status()}`);
    await ctx.dispose();
    return person.donorNumber as string | undefined;
  };

  test("printed statement shows the member's donor number only when one is set", async ({ page }) => {
    const original = await saveDonorNumber("D-1639");
    try {
      await page.addInitScript(() => { window.print = () => {}; window.close = () => {}; window.history.back = () => {}; });
      await page.goto(`/mobile/donate/print?year=${year}`);
      await expect(page.getByTestId("statement-donor-number")).toHaveText("Donor Number: D-1639", { timeout: 30000 });

      await saveDonorNumber(null);
      await page.reload();
      await expect(page.getByRole("heading", { name: `${year} Annual Giving Statement` })).toBeVisible({ timeout: 30000 });
      await expect(page.getByText("Donor Number")).toHaveCount(0);
    } finally {
      await saveDonorNumber(original || null);
    }
  });
});

// B1Admin > Settings > Giving: a church-written tax disclaimer, and a statement year that starts in July.
test.describe.serial("Mobile donate statement disclaimer and statement year", () => {
  const MAIN_API = process.env.API_BASE || "http://localhost:8084";
  const APP = process.env.BASE_URL || "http://grace.localtest.me:3301";
  const DEMO_PERSON_ID = "PER00000082";
  const DISCLAIMER = "Gifts to {churchName} are tax deductible as allowed by law. <b>x</b>";
  // The statement year that contains today, with a July start, and the one before it.
  const now = new Date();
  const current = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  const previous = current - 1;
  // March of the current July-June year's second half falls in the previous statement year, though it is the calendar year `current`.
  const giftDate = `${current}-03-10`;
  let batchId: string;

  const apiAuth = async (ctx: APIRequestContext) => {
    const login = await (await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = (login.userChurches || []).find((c: { church?: { id?: string } }) => c.church?.id === "CHU00000001");
    return { headers: { Authorization: `Bearer ${uc.jwt}` } };
  };

  const saveSettings = async (values: Record<string, string>) => {
    const ctx = await request.newContext();
    const auth = await apiAuth(ctx);
    const all: { keyName: string }[] = await (await ctx.get(`${MAIN_API}/membership/settings`, auth)).json();
    const rows = Object.entries(values).map(([keyName, value]) => ({ ...(all.find((s) => s.keyName === keyName) || { churchId: "CHU00000001", keyName }), public: 1, value }));
    const res = await ctx.post(`${MAIN_API}/membership/settings`, { ...auth, data: rows });
    if (!res.ok()) throw new Error(`settings save failed: ${res.status()}`);
    await ctx.post(`${APP}/api/revalidate/grace`);
    await ctx.dispose();
  };

  test.beforeAll(async () => {
    await saveSettings({ statementYearStartMonth: "7", statementDisclaimer: DISCLAIMER, memberGivingYears: "" });
    const ctx = await request.newContext();
    const auth = await apiAuth(ctx);
    batchId = (await (await ctx.post(`${MAIN_API}/giving/donationbatches`, { ...auth, data: [{ name: "Zacchaeus Statement Year", batchDate: giftDate }] })).json())[0].id;
    const donationId = (await (await ctx.post(`${MAIN_API}/giving/donations`, {
      ...auth,
      data: [{ batchId, personId: DEMO_PERSON_ID, donationDate: giftDate, amount: 123.45, currency: "usd", method: "Check", status: "complete" }]
    })).json())[0].id;
    await ctx.post(`${MAIN_API}/giving/funddonations`, { ...auth, data: [{ donationId, fundId: "FUN00000001", amount: 123.45 }] });
    await ctx.dispose();
  });

  test.afterAll(async () => {
    await saveSettings({ statementYearStartMonth: "", statementDisclaimer: "" });
    if (!batchId) return;
    const ctx = await request.newContext();
    await ctx.delete(`${MAIN_API}/giving/donationbatches/${batchId}`, await apiAuth(ctx));
    await ctx.dispose();
  });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => { window.print = () => {}; window.close = () => {}; window.history.back = () => {}; });
  });

  test("printed statement covers July to June and prints the church's disclaimer as plain text", async ({ page }) => {
    await page.goto(`/mobile/donate/print?year=${previous}`);
    await expect(page.getByRole("heading", { name: `${previous}–${current} Annual Giving Statement` })).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId("statement-period")).toHaveText(`Period: Jul 1, ${previous} - Jun 30, ${current}`);
    await expect(page.locator("table").last()).toContainText("$123.45");
    const disclaimer = page.getByTestId("statement-disclaimer");
    await expect(disclaimer).toHaveText(/^Gifts to .+ are tax deductible as allowed by law\. <b>x<\/b>$/);
    await expect(disclaimer).not.toContainText("{churchName}");
    await expect(disclaimer.locator("b")).toHaveCount(0);

    await page.goto(`/mobile/donate/print?year=${current}`);
    await expect(page.getByRole("heading", { name: `${current}–${current + 1} Annual Giving Statement` })).toBeVisible({ timeout: 30000 });
    await expect(page.getByText("$123.45")).toHaveCount(0);
  });

  test("history years are statement years", async ({ page }) => {
    await page.goto("/mobile/donate?view=history");
    const years = page.getByRole("group", { name: "Years" });
    await expect(years.getByRole("button", { name: `${current}–${current + 1}`, exact: true })).toBeVisible({ timeout: 30000 });
    await years.getByRole("button", { name: `${previous}–${current}`, exact: true }).click();
    await expect(page.locator("main")).toContainText("$123.45");
  });
});

// Mixed-currency giving: each gift keeps its own currency in the history list, but the Year-to-Date and
// history totals are converted into the church currency (USD on Grace). Use a fixed rate
// table so these browser assertions can run without contacting the exchange rate provider.
test.describe.serial("Mobile donate mixed-currency totals", () => {
  const MAIN_API = process.env.API_BASE || "http://localhost:8084";
  const DEMO_PERSON_ID = "PER00000082";
  const CONVERTED_NOTE = "Converted at current exchange rates";
  const useLiveRates = process.env.LIVE_EXCHANGE_RATES === "1";
  const fixedRates: Record<string, number> = { EUR: 0.8 };
  let batchId: string;
  let expectedYtd: string;
  let expectedAllTime: string;
  let rawYtd: string;

  const apiAuth = async (ctx: Awaited<ReturnType<typeof request.newContext>>) => {
    const res = await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } });
    const body = await res.json();
    const uc = (body.userChurches || []).find((c: any) => c.church?.id === "CHU00000001");
    return { headers: { Authorization: `Bearer ${uc.jwt}` } };
  };

  const usd = (value: number) => "$" + value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  test.beforeAll(async () => {
    const ctx = await request.newContext();
    const auth = await apiAuth(ctx);
    // Local calendar date, so the gift lands in the same year the page's year-to-date filter uses.
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const batchRes = await ctx.post(`${MAIN_API}/giving/donationbatches`, { ...auth, data: [{ name: "Zacchaeus Euro Gift", batchDate: today }] });
    expect(batchRes.ok()).toBeTruthy();
    batchId = (await batchRes.json())[0].id;
    const donationRes = await ctx.post(`${MAIN_API}/giving/donations`, {
      ...auth,
      data: [{ batchId, personId: DEMO_PERSON_ID, donationDate: today, amount: 100, currency: "eur", method: "Card", status: "complete" }]
    });
    expect(donationRes.ok()).toBeTruthy();
    const donationId = (await donationRes.json())[0].id;
    const fundRes = await ctx.post(`${MAIN_API}/giving/funddonations`, { ...auth, data: [{ donationId, fundId: "FUN00000001", amount: 100 }] });
    expect(fundRes.ok()).toBeTruthy();

    let rates = fixedRates;
    if (useLiveRates) {
      const ratesRes = await ctx.get(`${MAIN_API}/giving/donations/exchange-rates`, auth);
      expect(ratesRes.ok()).toBeTruthy();
      const table = await ratesRes.json();
      expect(table.base).toBe("usd");
      expect(table.rates?.EUR, "Api could not load EUR rates from Frankfurter").toBeGreaterThan(0);
      rates = table.rates;
    }

    const giftsRes = await ctx.get(`${MAIN_API}/giving/donations/my`, auth);
    expect(giftsRes.ok()).toBeTruthy();
    const gifts: any[] = await giftsRes.json();
    const year = new Date().getFullYear();
    const amountOf = (d: any) => Number(d.fund?.amount ?? d.amount ?? 0);
    const converted = (d: any) => ((d.currency || "usd").toLowerCase() === "usd" ? amountOf(d) : Number((amountOf(d) / rates[d.currency.toUpperCase()]).toFixed(2)));
    // The calendar year as sent: parsed as UTC, a Jan 1 gift falls in the year before for a tester west of UTC.
    const thisYear = gifts.filter((d) => String(d.donationDate).startsWith(`${year}-`));
    expectedYtd = usd(thisYear.reduce((sum, d) => sum + converted(d), 0));
    rawYtd = usd(thisYear.reduce((sum, d) => sum + amountOf(d), 0));
    expectedAllTime = usd(gifts.reduce((sum, d) => sum + converted(d), 0));
    expect(expectedYtd).not.toBe(rawYtd);
    await ctx.dispose();
  });

  test.afterAll(async () => {
    if (!batchId) return;
    const ctx = await request.newContext();
    const auth = await apiAuth(ctx);
    await ctx.delete(`${MAIN_API}/giving/donationbatches/${batchId}`, auth);
    await ctx.dispose();
  });

  test.beforeEach(async ({ page }) => {
    if (useLiveRates) return;
    await page.route("**/giving/donations/exchange-rates", (route) => route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      json: { base: "usd", rates: fixedRates }
    }));
  });

  test("Giving plate year-to-date total converts the euro gift and says so", async ({ page }) => {
    await page.goto("/mobile/donate");
    await expect(page.getByTestId("giving-ytd-total")).toHaveText(expectedYtd, { timeout: 30000 });
    await expect(page.getByTestId("giving-ytd-converted-note")).toHaveText(CONVERTED_NOTE);
  });

  test("History all-years total is converted while the gift row stays in euros", async ({ page }) => {
    await page.goto("/mobile/donate?view=history");
    const allYears = page.getByRole("group", { name: "Years" }).getByRole("button", { name: "All", exact: true });
    await allYears.waitFor({ state: "visible", timeout: 15000 });
    await allYears.click();
    await expect(page.getByTestId("giving-period-total")).toHaveText(expectedAllTime, { timeout: 30000 });
    await expect(page.getByTestId("giving-period-converted-note")).toHaveText(CONVERTED_NOTE);
    await expect(page.locator("main")).toContainText("€100.00");
  });
});

// Issue #1928: a bank gift stays pending for days until it settles. The member sees it in their history, tagged Pending,
// but it is not money received yet: totals, gift counts and statements leave it out.
test.describe.serial("Mobile donate pending bank gift", () => {
  const MAIN_API = process.env.API_BASE || "http://localhost:8084";
  const DEMO_PERSON_ID = "PER00000082";
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  let batchId: string;

  const apiAuth = async (ctx: APIRequestContext) => {
    const login = await (await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = (login.userChurches || []).find((c: { church?: { id?: string } }) => c.church?.id === "CHU00000001");
    return { headers: { Authorization: `Bearer ${uc.jwt}` } };
  };

  test.beforeAll(async () => {
    const ctx = await request.newContext();
    const auth = await apiAuth(ctx);
    batchId = (await (await ctx.post(`${MAIN_API}/giving/donationbatches`, { ...auth, data: [{ name: "Zacchaeus Pending Gift", batchDate: today }] })).json())[0].id;
    for (const gift of [{ amount: 41.11, status: "complete" }, { amount: 73.19, status: "pending" }]) {
      const res = await ctx.post(`${MAIN_API}/giving/donations`, { ...auth, data: [{ batchId, personId: DEMO_PERSON_ID, donationDate: today, currency: "usd", method: "ACH", ...gift }] });
      expect(res.ok()).toBeTruthy();
      const donationId = (await res.json())[0].id;
      await ctx.post(`${MAIN_API}/giving/funddonations`, { ...auth, data: [{ donationId, fundId: "FUN00000001", amount: gift.amount }] });
    }
    await ctx.dispose();
  });

  test.afterAll(async () => {
    if (!batchId) return;
    const ctx = await request.newContext();
    await ctx.delete(`${MAIN_API}/giving/donationbatches/${batchId}`, await apiAuth(ctx));
    await ctx.dispose();
  });

  test("history shows the pending gift but leaves it out of the total and the gift count", async ({ page }) => {
    const ctx = await request.newContext();
    const received: { donationDate: string; amount: number; fund?: { amount?: number } }[] = await (await ctx.get(`${MAIN_API}/giving/donations/my`, await apiAuth(ctx))).json();
    await ctx.dispose();
    const thisYear = received.filter((d) => String(d.donationDate).startsWith(`${now.getFullYear()}-`));
    const total = "$" + thisYear.reduce((sum, d) => sum + Number(d.fund?.amount ?? d.amount), 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const gifts = `${thisYear.length} ${thisYear.length === 1 ? "gift" : "gifts"}`;

    await page.goto("/mobile/donate?view=history");
    const main = page.locator("main");
    await expect(main.getByText("$41.11", { exact: true }).last()).toBeVisible({ timeout: 30000 });
    await expect(main.getByText("$73.19", { exact: true })).toBeVisible();
    await expect(main.getByText("Pending", { exact: true })).toHaveCount(1);
    await expect(page.getByTestId("giving-period-total")).toHaveText(total);
    await expect(main.getByText(`${gifts} · 1 pending`, { exact: true })).toBeVisible();

    await main.getByRole("link", { name: /Back to Giving/i }).click();
    await expect(page.getByTestId("giving-ytd-total")).toHaveText(total);
    await expect(main.getByText("$73.19", { exact: true })).toBeVisible();
  });

  test("printed statement leaves the pending gift out", async ({ page }) => {
    await page.addInitScript(() => { window.print = () => {}; window.close = () => {}; window.history.back = () => {}; });
    await page.goto(`/mobile/donate/print?year=${now.getFullYear()}`);
    await expect(page.locator("table").last()).toContainText("$41.11", { timeout: 30000 });
    await expect(page.getByText("$73.19")).toHaveCount(0);
  });
});

// Country receipt formats: the donor-facing statement mirrors the B1Admin legal block,
// driven by the church's statement-format settings.
test.describe.serial("Mobile donate statement receipt formats", () => {
  const MAIN_API = process.env.API_BASE || "http://localhost:8084";
  const REG_NUMBER = "119288945RR0001";

  // /membership/settings inserts a new row when no id is sent, so reuse existing ids
  // or every write leaves a duplicate key behind.
  const ORG_ADDRESS = "PO Box 100, Springfield, IL 62701";
  const setFormat = async (format: string, orgAddress = ORG_ADDRESS, registrationNumber = REG_NUMBER) => {
    const ctx = await request.newContext();
    const res = await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } });
    const body = await res.json();
    const uc = (body.userChurches || []).find((c: any) => c.church?.id === "CHU00000001");
    const auth = { headers: { Authorization: `Bearer ${uc.jwt}` } };
    const existing: any[] = await (await ctx.get(`${MAIN_API}/membership/settings`, auth)).json();
    const values: Record<string, string> = {
      statementFormat: format,
      statementRegistrationNumber: registrationNumber,
      statementOrgAddress: orgAddress,
      statementSignatory: "Pastor Grace Miller",
      statementCityOfIssue: "Toronto"
    };
    const settings = Object.keys(values).map((keyName) => {
      const found = existing.find((s) => s.keyName === keyName);
      return { ...(found || { churchId: "CHU00000001", public: 1, keyName }), value: values[keyName] };
    });
    const post = await ctx.post(`${MAIN_API}/membership/settings`, { ...auth, data: settings });
    expect(post.ok()).toBeTruthy();
    await ctx.dispose();
  };

  test.beforeEach(async ({ page }) => {
    // The print page auto-prints then routes back; keep it on screen to assert.
    await page.addInitScript(() => {
      window.print = () => {};
      window.close = () => {};
      window.history.back = () => {};
      window.history.go = () => {};
    });
  });

  test.afterAll(async () => {
    await setFormat("", "", "");
  });

  test("Canada format adds the CRA receipt block to the donor statement", async ({ page }) => {
    await setFormat("canada");
    await page.goto("/mobile/donate/print");
    const block = page.locator('[data-testid="statement-legal-block"]');
    await expect(block).toBeVisible({ timeout: 20000 });
    await expect(block).toContainText("Official Receipt for Income Tax Purposes");
    await expect(block).toContainText("Charity registration number: " + REG_NUMBER);
    await expect(block).toContainText("Place of issue: Toronto");
    await expect(block).toContainText("Eligible amount of gift for income tax purposes");
    await expect(block).toContainText("Canada Revenue Agency: canada.ca/charities-giving");
    await expect(block).toContainText(ORG_ADDRESS);
    // Already in the legal block, so not printed a second time with the church's details.
    await expect(page.getByTestId("statement-tax-id")).toHaveCount(0);
    await expect(page.getByTestId("statement-org-address")).toHaveCount(0);
  });

  test("standard format prints no receipt block, but prints the Tax ID and organization address", async ({ page }) => {
    await setFormat("");
    await page.goto("/mobile/donate/print");
    await expect(page.getByText("Statement Summary:")).toBeVisible({ timeout: 20000 });
    await expect(page.locator('[data-testid="statement-legal-block"]')).toHaveCount(0);
    await expect(page.getByTestId("statement-tax-id")).toHaveText("Tax ID: " + REG_NUMBER);
    await expect(page.getByTestId("statement-org-address")).toHaveText(ORG_ADDRESS);
  });

  test("standard format with a blank Tax ID and address prints neither", async ({ page }) => {
    await setFormat("", "", "");
    await page.goto("/mobile/donate/print");
    await expect(page.getByText("Statement Summary:")).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId("statement-tax-id")).toHaveCount(0);
    await expect(page.getByTestId("statement-org-address")).toHaveCount(0);
  });
});

// A gift saved as a calendar date comes back as UTC midnight; the printed statement must show
// the recorded day, not the day before, for a donor west of UTC.
test.describe.serial("Mobile donate printed statement gift dates", () => {
  test.use({ timezoneId: "America/Chicago", locale: "en-US" });

  const MAIN_API = process.env.API_BASE || "http://localhost:8084";
  const DEMO_PERSON_ID = "PER00000082";
  const year = new Date().getFullYear();
  const giftDate = `${year}-03-15`;
  const created: { batch?: string; donation?: string } = {};

  const apiAuth = async (ctx: Awaited<ReturnType<typeof request.newContext>>) => {
    const res = await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } });
    const body = await res.json();
    const uc = (body.userChurches || []).find((c: any) => c.church?.id === "CHU00000001");
    return { headers: { Authorization: `Bearer ${uc.jwt}` } };
  };

  test.beforeAll(async () => {
    const ctx = await request.newContext();
    const auth = await apiAuth(ctx);
    const [batch] = await (await ctx.post(`${MAIN_API}/giving/donationbatches`, { ...auth, data: [{ name: "Statement Date Batch", batchDate: giftDate }] })).json();
    created.batch = batch.id;
    const [donation] = await (await ctx.post(`${MAIN_API}/giving/donations`, {
      ...auth,
      data: [{ batchId: batch.id, personId: DEMO_PERSON_ID, donationDate: giftDate, amount: 13.81, method: "Check", methodDetails: "1381" }]
    })).json();
    created.donation = donation.id;
    const fd = await ctx.post(`${MAIN_API}/giving/funddonations`, { ...auth, data: [{ donationId: donation.id, fundId: "FUN00000001", amount: 13.81 }] });
    expect(fd.ok()).toBeTruthy();
    await ctx.dispose();
  });

  test.afterAll(async () => {
    const ctx = await request.newContext();
    const auth = await apiAuth(ctx);
    if (created.donation) await ctx.delete(`${MAIN_API}/giving/donations/${created.donation}`, auth);
    if (created.batch) await ctx.delete(`${MAIN_API}/giving/donationbatches/${created.batch}`, auth);
    await ctx.dispose();
  });

  test("statement row shows the recorded gift date", async ({ page }) => {
    // The print page auto-prints then routes back; keep it on screen to assert.
    await page.addInitScript(() => {
      window.print = () => {};
      window.close = () => {};
      window.history.back = () => {};
      window.history.go = () => {};
    });
    // Prod's Api runs in UTC and sends a calendar date as UTC midnight; a local Api west of UTC sends
    // local midnight instead, which hides the bug. Pin the gift to the prod wire shape.
    await page.route(/\/giving\/donations\/my(\?|$)/, async (route) => {
      const res = await route.fetch();
      const gifts: any[] = await res.json();
      for (const g of gifts) if (g.id === created.donation) g.donationDate = `${giftDate}T00:00:00.000Z`;
      await route.fulfill({ response: res, json: gifts });
    });
    await page.goto(`/mobile/donate/print?year=${year}`);
    // Early in the year this is the only gift, so the fund and statement totals read 13.81 too; only the gift row names the method.
    const row = page.locator("tr").filter({ hasText: "Check" }).filter({ hasText: "13.81" });
    await expect(row).toHaveCount(1, { timeout: 30000 });
    await expect(row.locator("td").first()).toHaveText(`Mar 15, ${year}`);
  });
});

test.describe("Public donate page links", () => {
  test("login button and help link point at current destinations", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/donate");
    const login = page.getByTestId("donate-login-button");
    await expect(login).toBeVisible({ timeout: 30000 });
    await expect(page.locator('a[href="/mobile/login?returnUrl=/mobile/donate"]')).toBeVisible();
    await expect(page.getByTestId("donate-instructions-link")).toHaveAttribute("href", /^https:\/\/support\.churchapps\.org\/docs\/b1-church\/giving\/making-donations\/?$/);
  });
});

// Lessons.church (CHU00000099) records gifts but has no payment gateway. A signed-in member still sees
// their history, year total and Print Statement on Giving, Me and Home; only online giving is hidden.
test.describe.serial("Mobile donate without online giving", () => {
  test.use({ storageState: { cookies: [], origins: [] }, baseURL: (process.env.BASE_URL || "http://grace.localtest.me:3301").replace("grace.", "lessonschurch.") });

  const MAIN_API = process.env.API_BASE || "http://localhost:8084";
  const CHURCH = "CHU00000099";
  const EMAIL = "lessons-admin@demo.churchapps.org";
  const PERSON = "PER00000099";

  let ctx: APIRequestContext;
  let headers: Record<string, string>;
  const created: { fund?: string; batch?: string; donation?: string; link?: string } = {};

  test.beforeAll(async () => {
    ctx = await request.newContext();
    const login = await (await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: EMAIL, password: "password" } })).json();
    const uc = login.userChurches.find((c: any) => c.church?.id === CHURCH);
    headers = { Authorization: `Bearer ${uc.jwt}` };
    const configured = await (await ctx.get(`${MAIN_API}/giving/gateways/configured/${CHURCH}`)).json();
    expect(configured.configured).toBe(false);

    const [fund] = await (await ctx.post(`${MAIN_API}/giving/funds`, { headers, data: [{ name: "E2E General Fund", taxDeductible: true }] })).json();
    created.fund = fund.id;
    const [batch] = await (await ctx.post(`${MAIN_API}/giving/donationbatches`, { headers, data: [{ name: "E2E Check Batch", batchDate: new Date() }] })).json();
    created.batch = batch.id;
    const [donation] = await (await ctx.post(`${MAIN_API}/giving/donations`, {
      headers,
      data: [{ batchId: batch.id, personId: PERSON, donationDate: new Date(), amount: 75, method: "Check", methodDetails: "1001" }]
    })).json();
    created.donation = donation.id;
    const fd = await ctx.post(`${MAIN_API}/giving/funddonations`, { headers, data: [{ donationId: donation.id, fundId: fund.id, amount: 75 }] });
    expect(fd.ok()).toBeTruthy();

    // Home only teases giving when the church's app nav has a donation link.
    const [link] = await (await ctx.post(`${MAIN_API}/content/links`, {
      headers,
      data: [{ churchId: CHURCH, category: "b1Tab", linkType: "donation", text: "Giving", sort: 20, visibility: "everyone" }]
    })).json();
    created.link = link.id;
  });

  test.afterAll(async () => {
    if (created.link) await ctx.delete(`${MAIN_API}/content/links/${created.link}`, { headers });
    if (created.donation) await ctx.delete(`${MAIN_API}/giving/donations/${created.donation}`, { headers });
    if (created.batch) await ctx.delete(`${MAIN_API}/giving/donationbatches/${created.batch}`, { headers });
    if (created.fund) await ctx.delete(`${MAIN_API}/giving/funds/${created.fund}`, { headers });
    await ctx.dispose();
  });

  const signIn = async (page: Page) => {
    await page.goto("/mobile/login");
    await page.locator('input[type="email"]').first().fill(EMAIL);
    await page.locator('input[type="password"]').first().fill("password");
    await page.locator('button[type="submit"]').first().click();
    await page.waitForURL(/\/mobile\/dashboard/, { timeout: 30000 });
  };

  test("member sees recorded gifts and Print Statement without online giving", async ({ page }) => {
    await signIn(page);
    await page.goto("/mobile/donate");
    const main = page.locator("main");
    await expect(main.getByTestId("giving-ytd-total")).toContainText(/\$\s?75\.00/, { timeout: 30000 });
    await expect(main.getByRole("button", { name: "Print Statement" })).toBeVisible();
    await expect(main.getByRole("button", { name: "Give", exact: true })).toHaveCount(0);
  });

  test("statement header does not overlap at phone width", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => { window.print = () => {}; window.history.back = () => {}; });
    await signIn(page);
    await page.goto("/mobile/donate/print");
    const email = page.getByText(EMAIL, { exact: true });
    await expect(email).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole("heading", { name: "Lessons.church Free Curriculum" })).toBeVisible();
    const fits = await email.evaluate((el) => el.scrollWidth <= el.clientWidth);
    expect(fits, "email overflows its column").toBe(true);
  });

  test("Me shows the giving shortcut without a gateway", async ({ page }) => {
    await signIn(page);
    await page.goto("/mobile/me");
    await expect(page.getByTestId("me-shortcut-donate")).toBeVisible({ timeout: 30000 });
  });

  test("Home shows the giving total without a Give button", async ({ page }) => {
    await signIn(page);
    await page.goto("/mobile/dashboard");
    await expect(page.getByTestId("home-giving-total")).toBeVisible({ timeout: 30000 });
    const main = page.locator("main");
    await expect(main.getByRole("button", { name: "Give", exact: true })).toHaveCount(0);
    // The teaser's Give is a link styled as a button.
    await expect(main.getByRole("link", { name: "Give", exact: true })).toHaveCount(0);
  });
});

// ChurchAppsSupport#1560: a gift's memo prints on the member's own statement; the internal note never does.
// The demo seed gives the demo user's gift from 30 days ago the memo "Youth trip" and the note "Demo donation".
test.describe("Mobile donate printed statement memo", () => {
  const year = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).getFullYear();

  test("statement prints a Memo column with the gift's memo and not its note", async ({ page }) => {
    // The print page auto-prints then routes back; keep it on screen to assert.
    await page.addInitScript(() => {
      window.print = () => {};
      window.close = () => {};
      window.history.back = () => {};
      window.history.go = () => {};
    });
    await page.goto(`/mobile/donate/print?year=${year}`);
    const details = page.locator("table").filter({ has: page.locator("th", { hasText: "Method" }) });
    await expect(details).toContainText("Youth trip", { timeout: 20000 });
    await expect(details.locator("th")).toHaveText(["Date", "Method", "Fund", "Memo", "Amount"]);
    await expect(details).not.toContainText("Demo donation");
  });
});

// An In-Kind gift recorded with no amount shows the item and no dollar value, on the member's statement and in their history.
// It is dated 2021, a year with no seeded gifts for the demo member.
test.describe.serial("Mobile donate in-kind gift with no amount", () => {
  const MAIN_API = process.env.API_BASE || "http://localhost:8084";
  const DEMO_PERSON_ID = "PER00000082";
  const FUND_NAME = "Zebedee In-Kind Fund";
  let ctx: APIRequestContext;
  let auth: { headers: { Authorization: string } };
  let batchId: string;
  let fundId: string;

  test.beforeAll(async () => {
    ctx = await request.newContext();
    const login = await (await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = (login.userChurches || []).find((c: { church?: { id?: string } }) => c.church?.id === "CHU00000001");
    auth = { headers: { Authorization: `Bearer ${uc.jwt}` } };
    const post = async (path: string, data: unknown[]) => (await (await ctx.post(`${MAIN_API}/giving/${path}`, { ...auth, data })).json())[0].id;
    fundId = await post("funds", [{ name: FUND_NAME, taxDeductible: true }]);
    batchId = await post("donationbatches", [{ name: "Zebedee In-Kind Member", batchDate: "2021-05-02" }]);
    const gift = { batchId, personId: DEMO_PERSON_ID, method: "In-Kind", currency: "usd", status: "complete" };
    await post("donations", [{ ...gift, donationDate: "2021-05-02", amount: 0, methodDetails: "Upright piano", fundDonations: [{ fundId, amount: 0 }] }]);
    await post("donations", [{ ...gift, donationDate: "2021-05-09", amount: 75, methodDetails: "Office chair", fundDonations: [{ fundId: "FUN00000001", amount: 75 }] }]);
  });

  test.afterAll(async () => {
    if (batchId) await ctx.delete(`${MAIN_API}/giving/donationbatches/${batchId}`, auth);
    if (fundId) await ctx.delete(`${MAIN_API}/giving/funds/${fundId}`, auth);
    await ctx.dispose();
  });

  test("printed statement names the item and leaves its amount empty", async ({ page }) => {
    // The print page auto-prints then routes back; keep it on screen to assert.
    await page.addInitScript(() => {
      window.print = () => {};
      window.close = () => {};
      window.history.back = () => {};
      window.history.go = () => {};
    });
    await page.goto("/mobile/donate/print?year=2021");
    const row = page.getByRole("row").filter({ hasText: "Upright piano" });
    await expect(row.getByRole("cell")).toHaveText([/2021/, "In-Kind - Upright piano", FUND_NAME, ""], { timeout: 20000 });
    // The fund table leaves a zero fund out, and a gift with an amount prints as before.
    await expect(page.getByRole("cell", { name: FUND_NAME })).toHaveCount(1);
    await expect(page.getByRole("row").filter({ hasText: "In-Kind" }).filter({ hasText: "$75.00" }).getByRole("cell").nth(1)).toHaveText("In-Kind");
    await expect(page.getByText("$0.00")).toHaveCount(0);
  });

  test("history lists the item with no amount", async ({ page }) => {
    await page.goto("/mobile/donate?view=history");
    await page.getByRole("group", { name: "Years" }).getByRole("button", { name: "2021", exact: true }).click();
    const main = page.locator("main");
    await expect(main.getByText("In-Kind - Upright piano")).toBeVisible({ timeout: 15000 });
    await expect(main.getByText("In-Kind - Office chair")).toBeVisible();
    await expect(main.getByText("$75.00").first()).toBeVisible();
    await expect(main.getByText("$0.00")).toHaveCount(0);
  });
});
