import { test, expect, request, type APIRequestContext } from "@playwright/test";

const MAIN_API = process.env.API_BASE || "http://localhost:8084";
const CHURCH_ID = "CHU00000001";
const GROUP_ID = "GRP00000030";

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

async function staffHeaders(ctx: APIRequestContext) {
  const login = await (await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
  const uc = (login.userChurches as { church?: { id?: string }; jwt: string }[]).find((c) => c.church?.id === CHURCH_ID)!;
  return { Authorization: `Bearer ${uc.jwt}` };
}

async function createEvent(ctx: APIRequestContext, headers: Record<string, string>, title: string, start: Date, end: Date) {
  const created = await ctx.post(`${MAIN_API}/content/events`, {
    headers,
    data: [{ churchId: CHURCH_ID, groupId: GROUP_ID, title, description: "", start: start.toISOString(), end: end.toISOString(), allDay: false, visibility: "public" }]
  });
  const id = (await created.json())[0]?.id as string;
  expect(id, "created event id").toBeTruthy();
  return id;
}

// ChurchAppsSupport#1784: an event that runs past midnight showed only on its start day, with a time line that had no dates.
test.describe("Mobile group events that span days", () => {
  test("an overnight event appears on the day it ends and its time line names both days", async ({ page }) => {
    const ctx = await request.newContext();
    const headers = await staffHeaders(ctx);
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 10, 16, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), 11, 10, 0, 0);
    const title = "Overnight Retreat " + Date.now();
    const eventId = await createEvent(ctx, headers, title, start, end);
    try {
      await page.goto(`/mobile/groups/${GROUP_ID}?activeTab=events`);
      const endDay = page.getByTestId(`day-${isoDate(end)}`);
      await expect(endDay).toBeVisible({ timeout: 20000 });
      await endDay.click();
      const main = page.locator("main");
      await expect(main.getByText(title)).toBeVisible({ timeout: 15000 });
      const dayLabel = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      await expect(main.getByText(new RegExp(`${dayLabel(start)},.*–.*${dayLabel(end)},`))).toBeVisible();
      if (process.env.PR_SCREENSHOT) await page.screenshot({ path: ".pr-screenshots/after.png", animations: "disabled" });
    } finally {
      await ctx.delete(`${MAIN_API}/content/events/${eventId}`, { headers }).catch(() => { });
      await ctx.dispose();
    }
  });

  test("an event that starts the night before the month begins still shows on the 1st", async ({ page }) => {
    const ctx = await request.newContext();
    const headers = await staffHeaders(ctx);
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 0, 20, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), 1, 10, 0, 0);
    const title = "Watch Night " + Date.now();
    const eventId = await createEvent(ctx, headers, title, start, end);
    try {
      await page.goto(`/mobile/groups/${GROUP_ID}?activeTab=events`);
      const firstDay = page.getByTestId(`day-${isoDate(end)}`);
      await expect(firstDay).toBeVisible({ timeout: 20000 });
      await firstDay.click();
      await expect(page.locator("main").getByText(title)).toBeVisible({ timeout: 15000 });
    } finally {
      await ctx.delete(`${MAIN_API}/content/events/${eventId}`, { headers }).catch(() => { });
      await ctx.dispose();
    }
  });
});
