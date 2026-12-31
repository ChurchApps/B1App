import { test, expect, request, type APIRequestContext, type Page } from "@playwright/test";
import { mobileLogoutButton } from "./helpers/mobile";

const MAIN_API = process.env.API_BASE || "http://localhost:8084";
const CHURCH_ID = "CHU00000001";

async function membershipHeaders(ctx: APIRequestContext) {
  const login = await ctx.post(`${MAIN_API}/membership/users/login`, {
    data: { email: "demo@b1.church", password: "password" },
    headers: { "Content-Type": "application/json" }
  });
  expect(login.ok()).toBeTruthy();
  const uc = (await login.json()).userChurches.find((c: any) => c.church?.id === CHURCH_ID);
  const jwt = uc.apis.find((a: any) => a.keyName === "MembershipApi").jwt;
  return { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" };
}

// The Events tab became the ?view=events slice behind the plate's "All events" link.
async function openEvents(page: Page, groupId: string) {
  await page.goto(`/mobile/groups/${groupId}`);
  await page.getByRole("button", { name: /^All events$/i }).click();
  await expect(page).toHaveURL(/view=events/, { timeout: 15000 });
}

test.describe("Mobile groups", () => {
  test.describe.configure({ mode: "serial" });
  test("groups page loads with logged-in chrome", async ({ page }) => {
    await page.goto("/mobile/groups");
    await expect(mobileLogoutButton(page)).toBeVisible();
  });

  test("shows demo user's seeded group memberships", async ({ page }) => {
    await page.goto("/mobile/groups");
    const body = page.locator("body");
    await expect(body).toContainText(/Sunday Morning Service|Adult Bible Class|Men's Bible Study/i, { timeout: 15000 });
  });

  test("legacy /mobile/myGroups slug routes to groups", async ({ page }) => {
    await page.goto("/mobile/myGroups");
    await expect(mobileLogoutButton(page)).toBeVisible();
  });

  test("tapping a group card navigates to its detail page", async ({ page }) => {
    await page.goto("/mobile/groups");
    const card = page.locator("main").getByText(/Adult Bible Class/i).first();
    await card.waitFor({ state: "visible", timeout: 15000 });
    await card.click();
    await expect(page).toHaveURL(/\/mobile\/groups\/GRP\d+/, { timeout: 15000 });
  });

  test("group detail plate shows About and the member-visible Messages section", async ({ page }) => {
    await page.goto("/mobile/groups/GRP00000004");
    await expect(mobileLogoutButton(page)).toBeVisible();
    const main = page.locator("main");
    await expect(main.getByRole("heading", { name: /^About$/i })).toBeVisible({ timeout: 15000 });
    await expect(main.getByRole("heading", { name: /^Messages$/i })).toBeVisible();
    await expect(main.getByRole("heading", { name: /^Members$/i })).toBeVisible();
    await expect(main.getByRole("button", { name: /^All events$/i })).toBeVisible();
    await expect(main.getByRole("button", { name: /^All resources$/i })).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(0);
  });

  test("group detail About section shows the group description", async ({ page }) => {
    await page.goto("/mobile/groups/GRP00000004");
    await expect(page.locator("main")).toContainText(/Bible study for adults/i, { timeout: 15000 });
  });

  test("All members opens the members slice and Back returns to the plate", async ({ page }) => {
    await page.goto("/mobile/groups/GRP00000004");
    await page.getByRole("button", { name: /^All members$/i }).click();
    await expect(page).toHaveURL(/view=members/, { timeout: 15000 });
    await expect(page.locator("main h1")).toHaveText(/^Members$/i);
    await page.getByRole("button", { name: /^Back to / }).click();
    await expect(page).not.toHaveURL(/view=/, { timeout: 15000 });
    await expect(page.locator("main").getByRole("heading", { name: /^About$/i })).toBeVisible();
  });

  test("group detail page resolves a slug as well as an id", async ({ page }) => {
    await page.goto("/mobile/groups/adult-bible-class");
    await expect(page.locator("main")).toContainText(/Adult Bible Class|Bible study for adults/i, { timeout: 15000 });
    await expect(page.locator("main").getByRole("heading", { name: /^About$/i })).toBeVisible();
  });

  test("authed non-member gets a join action and no contact form", async ({ page }) => {
    await page.goto("/mobile/groups/GRP00000005");
    await expect(page.locator("main h1")).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("join-group-button").or(page.getByTestId("request-to-join-button"))).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[data-testid^="group-contact-"]')).toHaveCount(0);
  });

  test("leaving a group asks for confirmation first", async ({ page }) => {
    await page.goto("/mobile/groups/GRP00000004");
    const leave = page.getByTestId("leave-group-button");
    await expect(leave).toBeVisible({ timeout: 15000 });
    await leave.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await expect(dialog).toContainText(/Leave this group/i);
    await dialog.getByRole("button", { name: /^Cancel$/i }).click();
    await expect(dialog).toBeHidden({ timeout: 5000 });
    await expect(leave).toBeVisible();
  });
});

// Issue #1208: the mobile Groups "Upcoming Events" section listed registration-enabled events that already ended.
test.describe.serial("Mobile groups upcoming events", () => {
  const PAST_TITLE = "Issue 1208 Past Registration Event";
  let staffJwt: string;
  let eventId: string;

  test.beforeAll(async () => {
    const ctx = await request.newContext();
    const loginRes = await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } });
    expect(loginRes.ok()).toBeTruthy();
    const loginBody = await loginRes.json();
    const uc = (loginBody.userChurches || []).find((c: any) => c.church?.id === CHURCH_ID) || loginBody.userChurches?.[0];
    staffJwt = uc?.jwt as string;
    expect(staffJwt, "staff jwt").toBeTruthy();

    const start = new Date();
    start.setDate(start.getDate() - 30);
    start.setHours(9, 0, 0, 0);
    const end = new Date(start);
    end.setHours(12, 0, 0, 0);

    const res = await ctx.post(`${MAIN_API}/content/events`, {
      headers: { Authorization: "Bearer " + staffJwt },
      data: [{ groupId: "GRP00000030", title: PAST_TITLE, start, end, allDay: false, visibility: "public", registrationEnabled: true, capacity: 20 }]
    });
    expect(res.ok()).toBeTruthy();
    eventId = (await res.json())[0]?.id;
    expect(eventId, "created event id").toBeTruthy();
    await ctx.dispose();
  });

  test.afterAll(async () => {
    if (!eventId) return;
    const ctx = await request.newContext();
    await ctx.delete(`${MAIN_API}/content/events/${eventId}`, { headers: { Authorization: "Bearer " + staffJwt } }).catch(() => { });
    await ctx.dispose();
  });

  test("past registration events are not listed under Upcoming Events", async ({ page }) => {
    await page.goto("/mobile/groups");
    const main = page.locator("main");
    await expect(main.getByText("Upcoming Events")).toBeVisible({ timeout: 15000 });
    await expect(main.getByText(/Vacation Bible School/i).first()).toBeVisible();
    await expect(main.getByText(PAST_TITLE)).toHaveCount(0);
  });
});

// The Events tab opens on today, so a run close to midnight must not push the event to tomorrow.
const laterToday = () => {
  const lastMinute = new Date();
  lastMinute.setHours(23, 59, 0, 0);
  return new Date(Math.min(Date.now() + 20 * 60 * 1000, lastMinute.getTime()));
};

// ChurchAppsSupport#1451: the group's event card still offered Register to a member already registered.
test.describe("Mobile group registered event", () => {
  test("the event card says Registered instead of offering Register", async ({ page }) => {
    const ctx = await request.newContext();
    const login = await (await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = login.userChurches.find((c: any) => c.church?.id === CHURCH_ID);
    const headers = { Authorization: `Bearer ${uc.jwt}` };
    const title = "Group Registered Event " + Date.now();
    // Sooner than any seeded event, so it is the group's next event.
    const start = laterToday();
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const created = await ctx.post(`${MAIN_API}/content/events`, {
      headers,
      data: [{ churchId: CHURCH_ID, groupId: "GRP00000030", title, description: "", start: start.toISOString(), end: end.toISOString(), allDay: false, visibility: "public", registrationEnabled: true, capacity: 100 }]
    });
    const eventId = (await created.json())[0]?.id;
    try {
      expect(eventId, "created event id").toBeTruthy();
      const reg = await ctx.post(`${MAIN_API}/content/registrations/register`, { headers, data: { churchId: CHURCH_ID, eventId, personId: uc.person?.id } });
      expect(reg.ok(), "registered the demo member").toBeTruthy();

      await page.goto("/mobile/groups/GRP00000030?activeTab=events");
      await expect(page.locator("main").getByText(title)).toBeVisible({ timeout: 20000 });
      // The innermost block holding both the title and its register action is the event's card.
      const card = page.locator("main div").filter({ has: page.getByText(title) }).filter({ has: page.getByRole("link", { name: /^Register(ed)?$/ }) }).last();
      await expect(card.getByRole("link", { name: "Registered", exact: true })).toBeVisible();
      await expect(card.getByRole("link", { name: "Register", exact: true })).toHaveCount(0);
    } finally {
      if (eventId) await ctx.delete(`${MAIN_API}/content/events/${eventId}`, { headers });
      await ctx.dispose();
    }
  });
});

// ChurchAppsSupport#1621: a group event offers its public page link so members can invite people outside the church.
test.describe("Mobile group event share", () => {
  test("Share copies the event's public page link when the phone has no share sheet", async ({ page }) => {
    const ctx = await request.newContext();
    const login = await (await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = login.userChurches.find((c: any) => c.church?.id === CHURCH_ID);
    const headers = { Authorization: `Bearer ${uc.jwt}` };
    const title = "Group Share Event " + Date.now();
    const start = laterToday();
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const created = await ctx.post(`${MAIN_API}/content/events`, {
      headers,
      data: [{ churchId: CHURCH_ID, groupId: "GRP00000030", title, description: "", start: start.toISOString(), end: end.toISOString(), allDay: false, visibility: "private", registrationEnabled: true, capacity: 100 }]
    });
    const eventId = (await created.json())[0]?.id;
    try {
      expect(eventId, "created event id").toBeTruthy();
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
        Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t: string) => { (window as any).__copied = t; } }, configurable: true });
      });
      await page.goto("/mobile/groups/GRP00000030?activeTab=events");
      // The old link shows the group overview first, with its own Share button, then swaps to the Events view.
      await expect(page).toHaveURL(/view=events/, { timeout: 15000 });
      await expect(page.locator("main").getByText(title)).toBeVisible({ timeout: 20000 });
      const share = page.getByTestId(`group-event-share-${eventId}`).first();
      await expect(share).toBeVisible();
      // Click auto-scrolls and retries if the calendar remounts while data loads.
      await share.click();
      await expect(page.getByText("Link copied to clipboard")).toBeVisible();
      if (process.env.PR_SCREENSHOT) await page.screenshot({ path: ".pr-screenshots/after.png", animations: "disabled" });
      const copied = await page.evaluate(() => (window as any).__copied as string);
      expect(copied).toContain(title);
      expect(copied).toMatch(new RegExp(`/events/${eventId}$`));
    } finally {
      if (eventId) await ctx.delete(`${MAIN_API}/content/events/${eventId}`, { headers });
      await ctx.dispose();
    }
  });
});

test.describe("Mobile group event registration (leader)", () => {
  test.describe.configure({ mode: "serial" });
  const GROUP_ID = "GRP00000023";

  test("leader can toggle registration on a new event and the fields round-trip", async ({ page }) => {
    await openEvents(page, GROUP_ID);

    const addBtn = page.getByRole("button", { name: /^Add Event$/i });
    await addBtn.waitFor({ state: "visible", timeout: 15000 });
    await addBtn.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await expect(dialog.getByText(/^New Event$/i)).toBeVisible();

    const titleMarker = `Reg Test ${Date.now()}`;
    await dialog.locator('[data-testid="event-title-input"]').fill(titleMarker);

    // MUI <Switch> uses role="switch", not "checkbox".
    await expect(dialog.getByLabel(/^Capacity$/)).toHaveCount(0);
    await dialog.getByRole("switch", { name: /Registration/i }).check();
    await expect(dialog.getByLabel(/^Capacity$/)).toBeVisible();
    await expect(dialog.getByLabel(/^Tags$/)).toBeVisible();
    await expect(dialog.getByLabel(/Registration Opens/i)).toBeVisible();
    await expect(dialog.getByLabel(/Registration Closes/i)).toBeVisible();

    await dialog.getByLabel(/^Capacity$/).fill("42");
    await dialog.getByLabel(/^Tags$/).fill("e2e,test");

    const saving = page.waitForResponse(r => new URL(r.url()).pathname === "/content/events" && r.request().method() === "POST");
    await dialog.getByRole("button", { name: /^Save$/ }).click();
    const saved = await saving;
    expect(saved.ok()).toBeTruthy();
    const eventId = (await saved.json())[0]?.id;
    expect(eventId).toBeTruthy();
    try {
      await expect(dialog).toBeHidden({ timeout: 10000 });
      // A recurring event may be listed before ours and opens a different dialog.
      const editEvent = page.getByRole("button", { name: /^Edit event$/i });
      const card = page.locator("main div").filter({ hasText: titleMarker }).filter({ has: editEvent }).last();
      await expect(card).toBeVisible({ timeout: 15000 });
      await card.getByRole("button", { name: /^Edit event$/i }).click();

      const editDialog = page.getByRole("dialog");
      await expect(editDialog.getByText(/^Edit event$/i)).toBeVisible();
      await expect(editDialog.getByTestId("event-title-input")).toHaveValue(titleMarker);
      await expect(editDialog.getByRole("switch", { name: /Registration/i })).toBeChecked();
      await expect(editDialog.getByLabel(/^Capacity$/)).toHaveValue("42");
    } finally {
      const headers = await membershipHeaders(page.request);
      await page.request.delete(`${MAIN_API}/content/events/${eventId}`, { headers });
    }
  });
});

// Issue #1082: label keys built from a prefix plus a variable were never harvested by
// /locale-sync, so Locale.label() returned the key itself. The mobile Edit event dialog
// rendered its reminder toggle as "mobile.group.reminders.enable".
test.describe.serial("Mobile group event reminders", () => {
  const GROUP_ID = "GRP00000023";
  const title = `Reminder Label Test ${Date.now()}`;
  let eventId: string;
  let auth: { headers: { Authorization: string } };

  test.beforeAll(async () => {
    const ctx = await request.newContext();
    const login = await (await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = (login.userChurches || []).find((c: any) => c.church?.id === CHURCH_ID) || login.userChurches?.[0];
    auth = { headers: { Authorization: "Bearer " + (uc?.jwt as string) } };

    // Today, so the event lands on the calendar day the tab opens to.
    const start = new Date();
    start.setHours(18, 0, 0, 0);
    const end = new Date(start);
    end.setHours(19, 0, 0, 0);
    const created = await (await ctx.post(`${MAIN_API}/content/events`, {
      ...auth,
      data: [{ groupId: GROUP_ID, title, start, end, allDay: false, visibility: "public" }]
    })).json();
    eventId = (Array.isArray(created) ? created[0] : created)?.id;
    expect(eventId, "created event id").toBeTruthy();
    await ctx.dispose();
  });

  // Leave no event behind: a stray row makes the neighboring group specs pick the wrong row.
  test.afterAll(async () => {
    const ctx = await request.newContext();
    if (eventId) await ctx.delete(`${MAIN_API}/content/events/${eventId}`, auth);
    await ctx.dispose();
  });

  test("the reminder controls in the Edit event dialog are localized", async ({ page }) => {
    await openEvents(page, GROUP_ID);

    const editEvent = page.getByRole("button", { name: /^Edit event$/i });
    const card = page
      .locator("main div")
      .filter({ hasText: title })
      .filter({ has: editEvent })
      .last();
    await expect(card).toBeVisible({ timeout: 15000 });
    await card.getByRole("button", { name: /^Edit event$/i }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await expect(dialog.getByText(/^Edit event$/i)).toBeVisible();

    await expect(dialog).not.toContainText("mobile.group.reminders.");
    await expect(dialog.getByText("Send reminders", { exact: true })).toBeVisible({ timeout: 10000 });
  });

  test("a leader can send event reminders by text", async ({ page }) => {
    // The demo texting provider is seeded disabled, which hides the Text options.
    await page.route("**/messaging/texting/status", (route) => route.fulfill({ json: { enabled: true } }));
    await openEvents(page, GROUP_ID);
    const editEvent = page.getByRole("button", { name: /^Edit event$/i });
    const card = page.locator("main div").filter({ hasText: title }).filter({ has: editEvent }).last();
    await expect(card).toBeVisible({ timeout: 15000 });
    await card.getByRole("button", { name: /^Edit event$/i }).click();

    const dialog = page.getByRole("dialog");
    await dialog.getByText("Send reminders", { exact: true }).click();
    const text = dialog.getByTestId("group-reminder-channel-sms").locator("input");
    await expect(text).toBeVisible({ timeout: 10000 });
    await text.check();
    await expect(dialog.getByText("Texts go out through your church's texting provider", { exact: false })).toBeVisible();

    const saved = page.waitForResponse((r) => r.url().includes(`/reminders/event/${eventId}`) && r.request().method() === "POST", { timeout: 15000 });
    await dialog.getByRole("button", { name: "Save Reminders" }).click();
    const body = (await saved).request().postDataJSON();
    expect(body.channels).toEqual(["push", "email", "sms"]);
  });

  // ChurchAppsSupport#1584: Send now beside Save Reminders sends the saved reminder right away.
  test("a leader can send the saved event reminder now", async ({ page }) => {
    await openEvents(page, GROUP_ID);
    const editEvent = page.getByRole("button", { name: /^Edit event$/i });
    const card = page.locator("main div").filter({ hasText: title }).filter({ has: editEvent }).last();
    await expect(card).toBeVisible({ timeout: 15000 });
    await card.getByRole("button", { name: /^Edit event$/i }).click();

    const dialog = page.getByRole("dialog");
    const sendNow = dialog.getByTestId("group-reminder-send-now-button");
    await expect(sendNow).toBeEnabled({ timeout: 15000 });
    const sent = page.waitForResponse((r) => r.url().includes(`/reminders/event/${eventId}/sendNow`) && r.ok(), { timeout: 15000 });
    await sendNow.click();
    const count = (await (await sent).json()).sent;
    expect(count).toBeGreaterThan(0);
    await expect(dialog.getByTestId("group-reminder-sent-now")).toHaveText(`Sent to ${count} people`);
  });

  test("leader cannot save a javascript: link as a group resource", async ({ page }) => {
    await page.goto(`/mobile/groups/${GROUP_ID}`);
    await page.getByRole("button", { name: /^All resources$/i }).click();
    await page.getByRole("button", { name: /^Add Link$/i }).click();
    await page.getByLabel("Link text").fill("Bad link");
    await page.getByLabel("URL").fill("javascript:alert(1)");
    await page.getByRole("button", { name: /^Add$/ }).click();
    await expect(page.getByText(/starts with http:\/\/ or https:\/\//i)).toBeVisible({ timeout: 5000 });
    await expect(page.locator("main")).not.toContainText("Bad link");
  });
});

test.describe.serial("Mobile recurring group event edits", () => {
  const GROUP_ID = "GRP00000023";
  const title = `Recurring Test ${Date.now()}`;
  let eventId: string;
  let seriesStart: Date;
  let auth: { headers: { Authorization: string } };

  const getEvent = async () => {
    const ctx = await request.newContext();
    const ev = await (await ctx.get(`${MAIN_API}/content/events/${eventId}`, auth)).json();
    await ctx.dispose();
    return ev;
  };

  const openTodaysOccurrence = async (page: any, name: string, scope: "this" | "future" | "all") => {
    await openEvents(page, GROUP_ID);
    const editEvent = page.getByRole("button", { name: /^Edit event$/i });
    const card = page.locator("main div").filter({ hasText: name }).filter({ has: editEvent }).last();
    await expect(card).toBeVisible({ timeout: 15000 });
    await card.getByRole("button", { name: /^Edit event$/i }).click();
    await expect(page.getByTestId(`edit-recurring-${scope}-radio`)).toBeVisible({ timeout: 10000 });
    await page.getByTestId(`edit-recurring-${scope}-radio`).click();
    await page.getByTestId("edit-recurring-save-button").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/^Edit event$/i)).toBeVisible({ timeout: 5000 });
    return dialog;
  };

  test.beforeAll(async () => {
    const ctx = await request.newContext();
    const login = await (await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = (login.userChurches || []).find((c: any) => c.church?.id === CHURCH_ID) || login.userChurches?.[0];
    auth = { headers: { Authorization: "Bearer " + (uc?.jwt as string) } };
    seriesStart = new Date();
    seriesStart.setDate(seriesStart.getDate() - 28);
    seriesStart.setHours(18, 0, 0, 0);
    const end = new Date(seriesStart);
    end.setHours(19, 0, 0, 0);
    const created = await (await ctx.post(`${MAIN_API}/content/events`, {
      ...auth,
      data: [{ groupId: GROUP_ID, title, start: seriesStart, end, allDay: false, visibility: "public", recurrenceRule: "FREQ=WEEKLY;INTERVAL=1" }]
    })).json();
    eventId = (Array.isArray(created) ? created[0] : created)?.id;
    expect(eventId, "created event id").toBeTruthy();
    await ctx.dispose();
  });

  test.afterAll(async () => {
    const ctx = await request.newContext();
    if (eventId) await ctx.delete(`${MAIN_API}/content/events/${eventId}`, auth);
    await ctx.dispose();
  });

  test("editing all occurrences from a later date keeps the series start", async ({ page }) => {
    const dialog = await openTodaysOccurrence(page, title, "all");
    const titleInput = dialog.getByRole("textbox", { name: "Title" });
    await expect(dialog.locator("#markdown-editor-wrapper")).toBeVisible();
    await titleInput.click();
    await titleInput.fill(title + " All");
    await dialog.getByRole("button", { name: /^Save Changes$/ }).click();
    await expect(dialog).toBeHidden({ timeout: 10000 });

    const ev = await getEvent();
    expect(ev.title).toBe(title + " All");
    expect(new Date(ev.start).getTime()).toBe(seriesStart.getTime());
  });

  test("deleting this and future occurrences keeps the earlier ones", async ({ page }) => {
    const dialog = await openTodaysOccurrence(page, title + " All", "future");
    page.once("dialog", (d) => d.accept());
    await dialog.getByRole("button", { name: /^Delete event$/i }).click();
    await expect(dialog).toBeHidden({ timeout: 10000 });

    const ev = await getEvent();
    expect(new Date(ev.start).getTime()).toBe(seriesStart.getTime());
    const until = /UNTIL=(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/.exec(ev.recurrenceRule || "");
    expect(until, ev.recurrenceRule).toBeTruthy();
    const untilDate = new Date(Date.UTC(+until![1], +until![2] - 1, +until![3], +until![4], +until![5], +until![6]));
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    expect(untilDate.getTime()).toBeLessThan(today.getTime());
    expect(untilDate.getTime()).toBeGreaterThan(seriesStart.getTime() + 20 * 86400000);
  });

  test("editing just this date asks before opening the editor and leaves the series alone", async ({ page }) => {
    const oneDateTitle = `One Date ${Date.now()}`;
    const onceTitle = `${oneDateTitle} Once`;
    const ctx = await request.newContext();
    const end = new Date(seriesStart);
    end.setHours(19, 0, 0, 0);
    const created = await (await ctx.post(`${MAIN_API}/content/events`, {
      ...auth,
      data: [{ groupId: GROUP_ID, title: oneDateTitle, start: seriesStart, end, allDay: false, visibility: "public", recurrenceRule: "FREQ=WEEKLY;INTERVAL=1" }]
    })).json();
    const seriesId = (Array.isArray(created) ? created[0] : created)?.id as string;
    expect(seriesId, "created event id").toBeTruthy();
    let oneOffId: string | undefined;

    try {
      await openEvents(page, GROUP_ID);
      const editEvent = page.getByRole("button", { name: /^Edit event$/i });
      const card = page.locator("main div").filter({ hasText: oneDateTitle }).filter({ has: editEvent }).last();
      await expect(card).toBeVisible({ timeout: 15000 });
      await card.getByRole("button", { name: /^Edit event$/i }).click();

      await expect(page.getByTestId("edit-recurring-this-radio")).toBeVisible({ timeout: 10000 });
      await expect(page.getByText("Edit event", { exact: true })).toHaveCount(0);

      await page.getByTestId("edit-recurring-this-radio").click();
      await page.getByTestId("edit-recurring-save-button").click();

      const dialog = page.getByRole("dialog");
      await expect(dialog.getByText("Edit event", { exact: true })).toBeVisible({ timeout: 5000 });
      await expect(dialog.getByText("Recurring", { exact: true })).toHaveCount(0);

      const titleInput = dialog.getByRole("textbox", { name: "Title" });
      await expect(dialog.locator("#markdown-editor-wrapper")).toBeVisible();
      await titleInput.click();
      await titleInput.fill(onceTitle);
      await dialog.getByRole("button", { name: /^Save Changes$/ }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 10000 });

      const list = await (await ctx.get(`${MAIN_API}/content/events/group/${GROUP_ID}`, auth)).json();
      const rows = Array.isArray(list) ? list : [];
      const original = rows.find((e: any) => e.id === seriesId);
      const oneOff = rows.find((e: any) => e.title === onceTitle);
      oneOffId = oneOff?.id;
      expect(original?.title).toBe(oneDateTitle);
      expect(original?.recurrenceRule || "").toContain("FREQ=WEEKLY");
      expect(oneOff, "standalone copy of this date").toBeTruthy();
      expect(oneOff.recurrenceRule || "").toBe("");
      expect(oneOff.id).not.toBe(seriesId);
    } finally {
      if (oneOffId) await ctx.delete(`${MAIN_API}/content/events/${oneOffId}`, auth);
      await ctx.delete(`${MAIN_API}/content/events/${seriesId}`, auth);
      await ctx.dispose();
    }
  });
});

test.describe.serial("Mobile group events list view", () => {
  const GROUP_ID = "GRP00000023";
  const stamp = Date.now();
  const titles = { past: `List Past ${stamp}`, today: `List Today ${stamp}`, early: `List Early ${stamp}`, late: `List Late ${stamp}` };
  const eventIds: string[] = [];
  let auth: { headers: { Authorization: string } };

  const at = (d: Date, hour: number) => { const x = new Date(d); x.setHours(hour, 0, 0, 0); return x; };

  test.beforeAll(async () => {
    const ctx = await request.newContext();
    const login = await (await ctx.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = (login.userChurches || []).find((c: any) => c.church?.id === CHURCH_ID) || login.userChurches?.[0];
    auth = { headers: { Authorization: "Bearer " + (uc?.jwt as string) } };

    const today = new Date();
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const nextMonth = (day: number) => new Date(today.getFullYear(), today.getMonth() + 1, day);
    // Late is created before Early so the list has to sort by date, not insertion order.
    const rows = [
      { title: titles.past, start: at(yesterday, 18) },
      { title: titles.today, start: at(today, 18) },
      { title: titles.late, start: at(nextMonth(20), 18) },
      { title: titles.early, start: at(nextMonth(5), 18) }
    ];
    for (const r of rows) {
      const end = new Date(r.start);
      end.setHours(19, 0, 0, 0);
      const created = await (await ctx.post(`${MAIN_API}/content/events`, {
        ...auth,
        data: [{ groupId: GROUP_ID, title: r.title, start: r.start, end, allDay: false, visibility: "public" }]
      })).json();
      const id = (Array.isArray(created) ? created[0] : created)?.id;
      expect(id, `created ${r.title}`).toBeTruthy();
      eventIds.push(id);
    }
    await ctx.dispose();
  });

  test.afterAll(async () => {
    const ctx = await request.newContext();
    for (const id of eventIds) await ctx.delete(`${MAIN_API}/content/events/${id}`, auth);
    await ctx.dispose();
  });

  test("list view shows upcoming events in date order and is remembered", async ({ page }) => {
    await openEvents(page, GROUP_ID);
    await page.getByRole("button", { name: /^List$/i }).click();

    const list = page.getByTestId("group-events-list");
    await expect(list).toContainText(titles.today, { timeout: 15000 });
    await expect(list).not.toContainText(titles.past);
    await expect(page.locator('[data-testid^="day-"]')).toHaveCount(0);

    await page.getByRole("button", { name: /^Next month$/i }).click();
    await expect(list).toContainText(titles.late, { timeout: 15000 });
    const text = await list.innerText();
    expect(text.indexOf(titles.early)).toBeGreaterThan(-1);
    expect(text.indexOf(titles.early)).toBeLessThan(text.indexOf(titles.late));

    await page.reload();
    await expect(page.getByTestId("group-events-list")).toContainText(titles.today, { timeout: 15000 });
  });

  test("month view brings the day grid back", async ({ page }) => {
    await openEvents(page, GROUP_ID);
    await page.getByRole("button", { name: /^Calendar$/i }).click();
    await expect(page.locator('[data-testid^="day-"]').first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("group-events-list")).toHaveCount(0);
  });
});

test.describe("Mobile group chat feed toggles", () => {
  test.describe.configure({ mode: "serial" });
  // Adult Bible Class: demo@b1.church is a member but not a leader, so the announcements feed is read-only for them.
  const GROUP_ID = "GRP00000004";
  let ctx: APIRequestContext;
  let headers: Record<string, string>;
  let original: any;

  const saveGroup = async (patch: Record<string, boolean>) => {
    const res = await ctx.post(`${MAIN_API}/membership/groups`, { headers, data: [{ ...original, ...patch }] });
    expect(res.ok()).toBeTruthy();
  };

  test.beforeAll(async () => {
    ctx = await request.newContext();
    headers = await membershipHeaders(ctx);
    original = await (await ctx.get(`${MAIN_API}/membership/groups/${GROUP_ID}`, { headers })).json();
    expect(original?.id).toBe(GROUP_ID);
  });

  test.afterAll(async () => {
    if (original?.id) await saveGroup({ discussionsEnabled: true, announcementsEnabled: true });
    await ctx?.dispose();
  });

  test("with discussions off, the chat opens straight to the announcements feed", async ({ page }) => {
    await saveGroup({ discussionsEnabled: false, announcementsEnabled: true });
    await page.goto(`/mobile/groups/${GROUP_ID}`);
    await page.getByTestId("group-open-chat").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await expect(dialog.getByTestId("group-chat-feed-label")).toHaveText(/Announcements/i);
    await expect(dialog.getByRole("button", { name: /^Back to chat$/i })).toHaveCount(0);
    await expect(dialog.getByText(/Only group leaders can post announcements/i)).toBeVisible();
    await expect(dialog.getByPlaceholder(/Send a message/i)).toHaveCount(0);
  });

  test("with both feeds off, the Messages section and Open chat are gone", async ({ page }) => {
    await saveGroup({ discussionsEnabled: false, announcementsEnabled: false });
    await page.goto(`/mobile/groups/${GROUP_ID}`);
    const main = page.locator("main");
    await expect(main.getByRole("heading", { name: /^Members$/i })).toBeVisible({ timeout: 15000 });
    await expect(main.getByRole("heading", { name: /^Messages$/i })).toHaveCount(0);
    await expect(page.getByTestId("group-open-chat")).toHaveCount(0);
  });

  test("with both feeds back on, the chat opens to discussions again", async ({ page }) => {
    await saveGroup({ discussionsEnabled: true, announcementsEnabled: true });
    await page.goto(`/mobile/groups/${GROUP_ID}`);
    await page.getByTestId("group-open-chat").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await expect(dialog.getByTestId("group-chat-feed-label")).toHaveText(/Chat/i);
    await expect(dialog.getByPlaceholder(/Send a message/i)).toBeVisible();
  });
});

// In the group "Add Event" dialog, turning on Recurring (Frequency defaults to
// Week) shows the S M T W T F S day buttons. Each button used to keep MUI's 64px
// minimum width inside a 5/12-wide cell, so the row ran past the dialog's right
// edge and the last Saturday button was cut off.
test.describe("Weekly recurrence day buttons fit the new-event dialog", () => {
  const GROUP_ID = "GRP00000023";

  async function openRecurringEditor(page: Page) {
    await page.goto(`/mobile/groups/${GROUP_ID}`);
    await page.getByRole("button", { name: /^All events$/i }).click();
    const addBtn = page.getByRole("button", { name: /^Add Event$/i });
    await addBtn.waitFor({ state: "visible", timeout: 15000 });
    await addBtn.click();

    const dialog = page.getByRole("dialog").filter({ hasText: /New Event/i });
    await expect(dialog).toBeVisible({ timeout: 5000 });
    // The description editor loads after the dialog opens and pushes the switches down; a click pressed during that move is lost.
    await expect(dialog.locator('[contenteditable="true"]')).toBeVisible();
    await dialog.getByRole("switch", { name: /Recurring/i }).check();
    return dialog;
  }

  for (const width of [1280, 390]) {
    test(`Saturday button sits inside the dialog at ${width}px wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const dialog = await openRecurringEditor(page);

      const saturday = dialog.getByTestId("weekday-s-button").last();
      await expect(saturday).toBeVisible({ timeout: 5000 });
      const content = dialog.locator(".MuiDialogContent-root");

      const satBox = await saturday.boundingBox();
      const contentBox = await content.boundingBox();
      expect(satBox && contentBox).toBeTruthy();
      expect(satBox!.x + satBox!.width).toBeLessThanOrEqual(contentBox!.x + contentBox!.width);
    });
  }
});
