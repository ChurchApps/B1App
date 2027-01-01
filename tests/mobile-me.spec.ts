import { test, expect } from "@playwright/test";
import { mobileLogoutButton } from "./helpers/mobile";
import { apiCall, doingUrl, getApi, membershipUrl } from "./helpers/api";

const contentUrl = (path: string) => `${process.env.API_BASE || "http://localhost:8084"}/content${path}`;

test.describe("Mobile Me page", () => {
  test("renders upcoming items and event rows navigate to the group", async ({ page }) => {
    await page.goto("/mobile/me");
    await expect(mobileLogoutButton(page)).toBeVisible({ timeout: 30000 });
    await expect(page.locator("main").getByRole("heading", { name: "Upcoming", exact: true })).toBeVisible({ timeout: 15000 });

    // The plate shows a three-item teaser; the full list lives in the ?view=upcoming slice.
    await page.goto("/mobile/me?view=upcoming");
    await expect(page.getByRole("button", { name: /Back to Me/i })).toBeVisible({ timeout: 15000 });
    const eventRow = page.getByTestId("me-item-event").first();
    await expect(eventRow).toBeVisible({ timeout: 15000 });
    await eventRow.click();
    await expect(page).toHaveURL(/\/mobile\/groups\//, { timeout: 15000 });
  });

  test("shows the event photo as a thumbnail on upcoming event rows", async ({ page }) => {
    // Give the timeline events a photo, the way B1Admin's calendar stores one. All of them: the
    // first one in the feed isn't necessarily among the upcoming rows the page shows.
    await page.route("**/events/timeline", async (route) => {
      const response = await route.fetch();
      const events = await response.json();
      if (Array.isArray(events)) events.forEach((e: { photoUrl?: string }) => { e.photoUrl = "/images/group.jpg"; });
      await route.fulfill({ response, json: events });
    });
    await page.goto("/mobile/me?view=upcoming");
    await expect(mobileLogoutButton(page)).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole("button", { name: /Back to Me/i })).toBeVisible({ timeout: 15000 });
    const photo = page.getByTestId("me-item-event").getByTestId("me-item-photo").first();
    await expect(photo).toBeVisible({ timeout: 15000 });
    await expect(photo).toHaveAttribute("src", "/images/group.jpg");
    await expect(page.getByTestId("me-item-serving").getByTestId("me-item-photo")).toHaveCount(0);
  });

  test("shows the record teasers and links, and Edit Profile opens the profile screen", async ({ page }) => {
    await page.goto("/mobile/me");
    await expect(mobileLogoutButton(page)).toBeVisible({ timeout: 30000 });
    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1 })).toContainText("Demo", { timeout: 15000 });
    await expect(main.getByRole("heading", { name: "My Groups", exact: true })).toBeVisible();
    await expect(main.getByRole("heading", { name: "Household", exact: true })).toBeVisible({ timeout: 15000 });
    await expect(main.getByTestId("me-shortcut-notificationPrefs")).toBeVisible({ timeout: 15000 });
    await expect(main.getByTestId("me-shortcut-messages")).toBeVisible();
    await expect(main.getByTestId("me-shortcut-donate")).toBeVisible();
    await expect(main.getByTestId("me-shortcut-registrations")).toBeVisible();
    // One registration reads "1 registration", not "1 registrations".
    await expect(main.getByText(/^(1 registration|(0|[2-9]|\d{2,}) registrations)$/)).toBeVisible();
    await main.getByTestId("me-shortcut-profileEdit").click();
    await expect(page).toHaveURL(/\/mobile\/profileEdit/, { timeout: 15000 });
  });

  test("shows a serving row and it navigates to plans", async ({ page }) => {
    await page.goto("/mobile/me?view=upcoming");
    await expect(mobileLogoutButton(page)).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole("button", { name: /Back to Me/i })).toBeVisible({ timeout: 15000 });
    const servingRow = page.getByTestId("me-item-serving").first();
    // Seeded assignments surface only if plan dates are upcoming.
    if (await servingRow.isVisible().catch(() => false)) {
      await servingRow.click();
      await expect(page).toHaveURL(/\/mobile\/plans/, { timeout: 15000 });
    }
  });

  test("lists the forms the member submitted and opens their answers read-only", async ({ page }) => {
    // Demo User (PER00000082) fills in the public VBS form themselves; FormElement sends the signed-in person as submittedBy.
    const childName = `E2E Child ${Date.now()}`;
    const api = await getApi("demo", "MembershipApi");
    const res = await apiCall(api, "post", membershipUrl("/formsubmissions"), [
      {
        formId: "FRM00000004",
        contentType: "form",
        contentId: "FRM00000004",
        submittedBy: "PER00000082",
        submissionDate: new Date().toISOString(),
        answers: [{ questionId: "QST00000013", value: childName }, { questionId: "QST00000014", value: "(217) 555-0100" }]
      }
    ]);
    expect(res.ok()).toBeTruthy();

    await page.goto("/mobile/me");
    await expect(mobileLogoutButton(page)).toBeVisible({ timeout: 30000 });
    const main = page.locator("main");
    await expect(main.getByRole("heading", { name: "My Forms", exact: true })).toBeVisible({ timeout: 15000 });
    const formRow = main.getByTestId("me-form-row").filter({ hasText: "VBS Registration (Public)" }).first();
    await expect(formRow).toBeVisible({ timeout: 15000 });
    await expect(formRow).toContainText(String(new Date().getFullYear()));

    await main.getByTestId("me-shortcut-myForms").click();
    await expect(page).toHaveURL(/\/mobile\/myForms/, { timeout: 15000 });
    await page.getByTestId("my-form-row").filter({ hasText: "VBS Registration (Public)" }).first().click();
    await expect(page.getByText(childName)).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Child Full Name").first()).toBeVisible();
    await expect(page.locator("main").getByRole("button", { name: /edit|delete/i })).toHaveCount(0);
  });

  test("a submission an admin assigns to a member shows in that member's My Forms", async ({ browser }) => {
    // #1356: /formsubmissions/my matched only submittedBy, so an anonymous submission moved to a person never reached them.
    const formName = `Assigned Form ${Date.now()}`;
    const api = await getApi("demo", "MembershipApi");
    const forms = await (await apiCall(api, "post", membershipUrl("/forms"), [{ name: formName, contentType: "form", restricted: false }])).json();
    const formId = forms[0].id;
    try {
      await apiCall(api, "post", membershipUrl("/questions"), [{ formId, fieldType: "Textbox", title: "Anything else?", required: false }]);
      const questions = await (await api.request.get(membershipUrl(`/questions/unrestricted?formId=${formId}`))).json();
      const sub = await api.request.post(membershipUrl("/formsubmissions"), {
        headers: { "Content-Type": "application/json" },
        data: [{ formId, contentType: "form", contentId: formId, answers: [{ questionId: questions[0].id, value: "Anonymous answer" }] }]
      });
      expect(sub.ok()).toBeTruthy();
      const submissionId = (await sub.json())[0].id;
      const moved = await apiCall(api, "post", membershipUrl(`/formsubmissions/${submissionId}/person`), { personId: "PER00000080" });
      expect(moved.ok()).toBeTruthy();

      const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, serviceWorkers: "block" });
      const page = await context.newPage();
      await page.goto("/mobile/login");
      await page.locator('input[type="email"]').first().fill("counter@b1.church");
      await page.locator('input[type="password"]').first().fill("password");
      await page.locator('button[type="submit"]').first().click();
      await page.waitForURL(/\/mobile\/dashboard/, { timeout: 30000 });
      await page.goto("/mobile/myForms");
      await expect(page.locator("main").getByTestId("my-form-row").filter({ hasText: formName })).toBeVisible({ timeout: 20000 });
      await context.close();
    } finally {
      await apiCall(api, "delete", membershipUrl(`/forms/${formId}`));
      await api.request.dispose();
    }
  });

  test("shows the member's attendance and its full history", async ({ page }) => {
    await page.goto("/mobile/me");
    await expect(mobileLogoutButton(page)).toBeVisible({ timeout: 30000 });
    const main = page.locator("main");
    await expect(main.getByRole("heading", { name: "My Attendance", exact: true })).toBeVisible({ timeout: 15000 });
    await expect(main.getByTestId("me-attendance-row").first()).toBeVisible({ timeout: 15000 });

    await main.getByTestId("me-shortcut-myAttendance").click();
    await expect(page).toHaveURL(/\/mobile\/myAttendance/, { timeout: 15000 });
    await expect(page.getByTestId("my-attendance-row").first()).toBeVisible({ timeout: 15000 });
  });
});

test.describe("Mobile Me page serving times", () => {
  // Demo church is in Central time; plans store a date only, so the row used to show a made-up midnight time.
  test.use({ timezoneId: "America/Chicago" });

  test("serving rows show the team's service time, not midnight", async ({ page }) => {
    // demo.sql seeds the plan's service time at 10:00; what instant that is depends on the Api's
    // time zone, so read it back and expect it rendered in the browser's zone.
    const api = await getApi("demo");
    const times = await (await apiCall(api, "get", doingUrl("/times/plans?planIds=PLA00000001"))).json();
    await api.request.dispose();
    const start = new Date(times.find((t: { startTime?: string }) => t.startTime).startTime);
    const expected = start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
    expect(expected).not.toBe("12:00 AM");

    await page.goto("/mobile/me?view=upcoming");
    await expect(mobileLogoutButton(page)).toBeVisible({ timeout: 30000 });
    const servingRow = page.getByTestId("me-item-serving").filter({ hasText: "Sound Tech" });
    await expect(servingRow).toBeVisible({ timeout: 15000 });
    await expect(servingRow).toContainText(expected);
  });

  test("a declined position is left out of Upcoming, in the list and the calendar", async ({ page }) => {
    const api = await getApi("demo");
    const times = await (await apiCall(api, "get", doingUrl("/times/plans?planIds=PLA00000001"))).json();
    await api.request.dispose();
    const start = new Date(times.find((t: { startTime?: string }) => t.startTime).startTime);

    // Two positions on the same upcoming plan: Sound Tech accepted, Projection Tech declined.
    await page.route("**/assignments/my", async (route) => {
      const response = await route.fetch({ maxRetries: 1 });
      const soundTech = (await response.json()).find((a: { positionId?: string }) => a.positionId === "POS00000008");
      await route.fulfill({
        response,
        json: [
          { ...soundTech, status: "Accepted" },
          { ...soundTech, id: "ASSdeclined", positionId: "POS00000009", status: "Declined" }
        ]
      });
    });

    await page.goto("/mobile/me?view=upcoming");
    await expect(mobileLogoutButton(page)).toBeVisible({ timeout: 30000 });
    const serving = page.getByTestId("me-item-serving");
    await expect(serving.filter({ hasText: "Sound Tech" })).toBeVisible({ timeout: 15000 });
    await expect(serving.filter({ hasText: "Projection Tech" })).toHaveCount(0);

    await page.getByTestId("me-upcoming-toggle").getByRole("button", { name: "Calendar" }).click();
    const chicagoDate = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
    if (chicagoDate(start).slice(0, 7) !== chicagoDate(new Date()).slice(0, 7)) await page.getByRole("button", { name: "Next month" }).click();
    await page.getByTestId(`day-${chicagoDate(start)}`).click();
    const daysServing = page.getByTestId("me-selected-day").getByTestId("me-item-serving");
    await expect(daysServing.filter({ hasText: "Sound Tech" })).toBeVisible();
    await expect(daysServing.filter({ hasText: "Projection Tech" })).toHaveCount(0);
  });
});

test.describe("Mobile Me page calendar", () => {
  const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  test("Upcoming switches to a month calendar of everything the member can see", async ({ page }) => {
    await page.goto("/mobile/me?view=upcoming");
    await expect(mobileLogoutButton(page)).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId("me-item-event").first()).toBeVisible({ timeout: 15000 });

    const toggle = page.getByTestId("me-upcoming-toggle");
    await expect(toggle.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
    await toggle.getByRole("button", { name: "Calendar" }).click();

    for (let i = 0; i < 7; i++) await expect(page.getByTestId(`weekday-${i}`)).toBeVisible();
    const today = new Date();
    await expect(page.getByTestId(`day-${isoDate(today)}`)).toHaveAttribute("aria-pressed", "true");

    // Demo groups meet weekly and only what is still to come gets a dot, so in a month's last week look at the next month.
    const weekAhead = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
    const shownMonth = new Date(weekAhead.getFullYear(), weekAhead.getMonth(), 1);
    if (shownMonth.getMonth() !== today.getMonth()) {
      await page.getByRole("button", { name: "Next month" }).click();
      await expect(page.getByTestId(`day-${isoDate(shownMonth)}`)).toBeVisible();
    }
    const dayWithEvents = page.locator('[data-testid^="day-"]:has(i)').first();
    await expect(dayWithEvents).toBeVisible({ timeout: 15000 });
    await dayWithEvents.click();
    await expect(page.getByTestId("me-selected-day").getByTestId("me-item-event").first()).toBeVisible();

    const title = page.getByTestId("me-month-title");
    const thisMonth = await title.textContent();
    await page.getByRole("button", { name: "Next month" }).click();
    await expect(title).not.toHaveText(thisMonth || "");
    const nextMonth = new Date(shownMonth.getFullYear(), shownMonth.getMonth() + 1, 1);
    await expect(page.getByTestId(`day-${isoDate(nextMonth)}`)).toBeVisible();

    // The choice sticks across visits, like the group Events tab.
    await page.reload();
    await expect(page.getByTestId("me-upcoming-toggle").getByRole("button", { name: "Calendar" })).toHaveAttribute("aria-pressed", "true", { timeout: 30000 });
  });

  test("Subscribe fetches the member's own secret calendar feed link", async ({ page }) => {
    await page.goto("/mobile/me?view=upcoming");
    await expect(mobileLogoutButton(page)).toBeVisible({ timeout: 30000 });
    const subscribe = page.getByTestId("me-subscribe");
    await expect(subscribe).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Anyone with this link can see your groups' events.")).toBeVisible();
    const mine = page.waitForResponse((r) => r.url().includes("/events/subscribe/mine"));
    await subscribe.click();
    const feed = await (await mine).json();
    expect(feed.token).toBeTruthy();
  });

  test("the personal feed serves the member's group events only with a valid token", async () => {
    const api = await getApi("demo", "ContentApi");
    try {
      const mineRes = await apiCall(api, "get", contentUrl("/events/subscribe/mine"));
      expect(mineRes.ok()).toBeTruthy();
      const { churchId, personId, token } = await mineRes.json();
      expect(churchId).toBe(api.churchId);
      expect(personId).toBeTruthy();

      const feedUrl = contentUrl(`/events/subscribe?churchId=${churchId}&personId=${personId}&token=${encodeURIComponent(token)}`);
      const feed = await api.request.get(feedUrl);
      expect(feed.status()).toBe(200);
      expect(feed.headers()["content-type"]).toContain("text/calendar");
      expect(await feed.text()).toContain("BEGIN:VEVENT");

      const bad = await api.request.get(contentUrl(`/events/subscribe?churchId=${churchId}&personId=${personId}&token=bad`));
      expect(bad.status()).toBe(401);
    } finally {
      await api.request.dispose();
    }
  });
});
