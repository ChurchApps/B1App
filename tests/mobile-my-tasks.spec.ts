import { test, expect, request, type APIRequestContext } from "@playwright/test";
import { mobileSignedInChrome } from "./helpers/mobile";

const API = process.env.API_BASE || "http://localhost:8084";
const DEMO_PERSON = "PER00000082";

// Cards and open tasks assigned to the signed-in member show on Me and Home, and a card can be worked from the app.
test.describe.serial("Mobile my cards and tasks", () => {
  let ctx: APIRequestContext;
  let headers: Record<string, string>;
  let messagingHeaders: Record<string, string>;
  let cardId = "";
  let taskId = "";

  test.beforeAll(async () => {
    ctx = await request.newContext();
    const login = await (await ctx.post(`${API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = login.userChurches.find((c: any) => c.church?.id === "CHU00000001");
    const doing = uc.apis.find((a: any) => a.keyName === "DoingApi");
    headers = { Authorization: `Bearer ${doing.jwt}` };
    messagingHeaders = { Authorization: `Bearer ${uc.apis.find((a: any) => a.keyName === "MessagingApi").jwt}` };

    // A card about Donald Clark on the Membership Class "Attended" step (no outcomes), assigned to the demo user.
    const card = await (await ctx.post(`${API}/doing/tasks/addToWorkflow`, {
      headers,
      data: { workflowId: "WFL00000002", stepId: "WFS00000005", associatedWith: { type: "person", id: "PER00000080", label: "Donald Clark" } }
    })).json();
    cardId = card.id;
    await ctx.post(`${API}/doing/tasks/${cardId}/reassign`, { headers, data: { assignedToType: "person", assignedToId: DEMO_PERSON, assignedToLabel: "Demo User" } });

    const tasks = await (await ctx.post(`${API}/doing/tasks`, {
      headers,
      data: [{ title: "Call Donald Clark about ushers", status: "Open", assignedToType: "person", assignedToId: DEMO_PERSON, assignedToLabel: "Demo User", createdByType: "person", createdById: "PER00000027", createdByLabel: "Michael Davis", associatedWithType: "person", associatedWithId: "PER00000080", associatedWithLabel: "Donald Clark" }]
    })).json();
    taskId = tasks[0].id;
  });

  test.afterAll(async () => {
    if (cardId) await ctx.post(`${API}/doing/tasks/${cardId}/remove`, { headers, data: {} });
    if (taskId) {
      const task = await (await ctx.get(`${API}/doing/tasks/${taskId}`, { headers, maxRetries: 1 })).json();
      await ctx.post(`${API}/doing/tasks`, { headers, data: [{ ...task, status: "Closed", dateClosed: new Date().toISOString() }] });
    }
    await ctx.dispose();
  });

  test("Me lists my cards and my open tasks", async ({ page }) => {
    await page.goto("/mobile/me");
    await expect(mobileSignedInChrome(page)).toBeVisible({ timeout: 30000 });
    const main = page.locator("main");
    const cards = main.getByTestId("me-cards-section");
    await expect(cards.getByRole("heading", { name: "My cards", exact: true })).toBeVisible({ timeout: 20000 });
    await expect(cards.getByTestId("task-row-card").filter({ hasText: "Donald Clark" })).toBeVisible();
    await expect(cards.getByTestId("task-row-card").filter({ hasText: "James Wilson" })).toBeVisible();

    const tasks = main.getByTestId("me-tasks-section");
    await expect(tasks.getByRole("heading", { name: "My tasks", exact: true })).toBeVisible();
    await expect(tasks.getByTestId("task-row-task").filter({ hasText: "Call Donald Clark about ushers" })).toBeVisible();

    // A plain task opens read-only: who it is about and its notes, no Complete.
    await tasks.getByTestId("task-row-task").filter({ hasText: "Call Donald Clark about ushers" }).click();
    const taskSheet = page.getByRole("dialog");
    await expect(taskSheet.getByText("Michael Davis", { exact: true })).toBeVisible({ timeout: 15000 });
    await expect(taskSheet.getByText("Donald Clark", { exact: true })).toBeVisible();
    await expect(taskSheet.getByRole("button", { name: "Complete" })).toHaveCount(0);
    // ChurchAppsSupport#1574: the assignee can call or email the person the task is about.
    await expect(taskSheet.getByTestId("task-contact-phone")).toHaveAttribute("href", /^tel:\(217\) 555-25/, { timeout: 15000 });
    await expect(taskSheet.getByTestId("task-contact-email")).toHaveAttribute("href", "mailto:donald.clark@email.com");
  });

  // ChurchAppsSupport#1731: a plain task assigned without a first note still lets the assignee start its notes.
  test("the assignee can add the first note to a plain task", async ({ page }) => {
    await page.goto("/mobile/me");
    await expect(mobileSignedInChrome(page)).toBeVisible({ timeout: 30000 });
    const tasks = page.locator("main").getByTestId("me-tasks-section");
    await tasks.getByTestId("task-row-task").filter({ hasText: "Call Donald Clark about ushers" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText("Michael Davis", { exact: true })).toBeVisible({ timeout: 15000 });
    await expect(sheet.getByText("Notes", { exact: true })).toBeVisible();

    const composer = sheet.getByPlaceholder(/Type a message/i);
    await composer.fill("Left Donald Clark a voicemail");
    // The format row under the box closes on blur and moves Send, so leave the box before clicking.
    await composer.blur();
    await sheet.locator("button").filter({ has: page.getByText("send", { exact: true }) }).click();
    await expect(composer).toHaveValue("", { timeout: 15000 });
    await expect(sheet.getByText("Left Donald Clark a voicemail")).toBeVisible();
    await expect.poll(async () => (await (await ctx.get(`${API}/doing/tasks/${taskId}`, { headers, maxRetries: 1 })).json()).conversationId, { timeout: 15000 }).toBeTruthy();
  });

  test("a card opens a sheet that snoozes and completes it", async ({ page }) => {
    await page.goto("/mobile/me");
    await expect(mobileSignedInChrome(page)).toBeVisible({ timeout: 30000 });
    const cards = page.locator("main").getByTestId("me-cards-section");
    await cards.getByTestId("task-row-card").filter({ hasText: "Donald Clark" }).click();

    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("heading", { name: "Donald Clark" })).toBeVisible({ timeout: 15000 });
    await expect(sheet.getByText("Attended")).toBeVisible({ timeout: 15000 });
    await expect(sheet.getByRole("link", { name: "Donald Clark" })).toHaveAttribute("href", "/mobile/community/PER00000080");
    await expect(sheet.getByTestId("task-contact-phone")).toHaveAttribute("href", /^tel:\(217\) 555-25/, { timeout: 15000 });
    await expect(sheet.getByTestId("task-contact-email")).toHaveAttribute("href", "mailto:donald.clark@email.com");
    await expect(sheet.getByText("Notes", { exact: true })).toBeVisible();

    await sheet.getByRole("button", { name: "3 days" }).click();
    await expect(sheet.getByTestId("card-snoozed-until")).toBeVisible({ timeout: 15000 });
    await expect(cards.getByTestId("task-row-card").filter({ hasText: "Donald Clark" }).getByText("Snoozed")).toBeVisible({ timeout: 15000 });

    await sheet.getByRole("button", { name: "Complete" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 15000 });
    await expect(cards.getByTestId("task-row-card").filter({ hasText: "Donald Clark" })).toHaveCount(0, { timeout: 15000 });
    cardId = "";
  });

  test("Home teases follow-ups and links to the full list", async ({ page }) => {
    await page.goto("/mobile/dashboard");
    await expect(mobileSignedInChrome(page)).toBeVisible({ timeout: 30000 });
    const teaser = page.locator("main").getByTestId("home-tasks-section");
    await expect(teaser.getByRole("heading", { name: "Your follow-ups" })).toBeVisible({ timeout: 20000 });
    await expect(teaser.getByTestId("task-row-card").first()).toBeVisible();
    await teaser.getByRole("link", { name: "All" }).click();

    await expect(page).toHaveURL(/\/mobile\/myTasks/, { timeout: 15000 });
    // Home stays mounted behind the new screen, so read the rows from the list's own sections.
    const cardsList = page.getByRole("region", { name: "Cards", exact: true });
    await expect(cardsList).toBeVisible({ timeout: 15000 });
    await expect(cardsList.getByTestId("task-row-card").filter({ hasText: "James Wilson" })).toBeVisible();
    const tasksList = page.getByRole("region", { name: "Tasks", exact: true });
    await expect(tasksList.getByTestId("task-row-task").filter({ hasText: "Call Donald Clark about ushers" })).toBeVisible();
  });

  // ChurchAppsSupport#1494: the Api returns tasks oldest first and cards soonest due first; the app shows the newest on top.
  test("follow-ups list the newest task and card first", async ({ page }) => {
    const base = { status: "Open", assignedToType: "person", assignedToId: DEMO_PERSON, assignedToLabel: "Demo User", associatedWithType: "person", associatedWithId: "PER00000080", associatedWithLabel: "Donald Clark" };
    const cards = [
      { ...base, id: "CRDOLD", workflowId: "WFL00000002", stepId: "WFS00000005", taskNumber: 901, title: "Older card for Donald Clark", dateCreated: "2026-01-05T10:00:00Z", dueDate: "2026-01-10T00:00:00Z" },
      { ...base, id: "CRDNEW", workflowId: "WFL00000002", stepId: "WFS00000005", taskNumber: 902, title: "Newer card for Donald Clark", dateCreated: "2026-03-05T10:00:00Z", dueDate: "2026-12-10T00:00:00Z" }
    ];
    const tasks = [
      { ...base, id: "TSKOLD", taskNumber: 903, title: "Older task about Donald Clark", dateCreated: "2026-01-06T10:00:00Z" },
      { ...base, id: "TSKNEW", taskNumber: 904, title: "Newer task about Donald Clark", dateCreated: "2026-03-06T10:00:00Z" }
    ];
    await page.route("**/doing/tasks/cards/my", (route) => route.fulfill({ json: cards }));
    await page.route(/\/doing\/tasks$/, (route) => route.fulfill({ json: tasks }));
    await page.goto("/mobile/myTasks");
    await expect(mobileSignedInChrome(page)).toBeVisible({ timeout: 30000 });
    const cardsList = page.getByRole("region", { name: "Cards", exact: true });
    await expect(cardsList.getByTestId("task-row-card")).toHaveCount(2, { timeout: 20000 });
    await expect(cardsList.getByTestId("task-row-card").first()).toContainText("Newer card for Donald Clark");
    const tasksList = page.getByRole("region", { name: "Tasks", exact: true });
    await expect(tasksList.getByTestId("task-row-task")).toHaveCount(2);
    await expect(tasksList.getByTestId("task-row-task").first()).toContainText("Newer task about Donald Clark");
  });

  // ChurchAppsSupport#1577: a task and a card show when they were created, date and time.
  test("task and card sheets show the full creation date and time", async ({ page }) => {
    const base = { status: "Open", assignedToType: "person", assignedToId: DEMO_PERSON, assignedToLabel: "Demo User", associatedWithType: "person", associatedWithId: "PER00000080", associatedWithLabel: "Donald Clark", createdByLabel: "Michael Davis" };
    await page.route("**/doing/tasks/cards/my", (route) => route.fulfill({ json: [{ ...base, id: "CRDTIME", workflowId: "WFL00000002", stepId: "WFS00000005", taskNumber: 905, title: "Timed card for Donald Clark", dateCreated: "2026-11-14T19:37:00Z" }] }));
    await page.route(/\/doing\/tasks$/, (route) => route.fulfill({ json: [{ ...base, id: "TSKTIME", taskNumber: 906, title: "Timed task about Donald Clark", dateCreated: "2026-11-14T19:37:00Z" }] }));
    const dateTime = /Nov 1[45], 2026,? \d{1,2}:37\s?[AP]M/;

    await page.goto("/mobile/me");
    await expect(mobileSignedInChrome(page)).toBeVisible({ timeout: 30000 });
    await page.locator("main").getByTestId("task-row-task").filter({ hasText: "Timed task about Donald Clark" }).click({ timeout: 20000 });
    await expect(page.getByRole("dialog").getByText(dateTime)).toBeVisible({ timeout: 15000 });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 15000 });

    await page.locator("main").getByTestId("task-row-card").filter({ hasText: "Donald Clark" }).first().click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText("Created", { exact: true })).toBeVisible({ timeout: 15000 });
    await expect(sheet.getByText(dateTime)).toBeVisible();
  });

  test("sections stay hidden when nothing is assigned", async ({ page }) => {
    await page.route("**/doing/tasks/cards/my", (route) => route.fulfill({ json: [] }));
    await page.route(/\/doing\/tasks$/, (route) => route.fulfill({ json: [] }));
    await page.goto("/mobile/me");
    await expect(mobileSignedInChrome(page)).toBeVisible({ timeout: 30000 });
    const main = page.locator("main");
    await expect(main.getByRole("heading", { name: "My Groups", exact: true })).toBeVisible({ timeout: 20000 });
    await expect(main.getByTestId("me-cards-section")).toHaveCount(0);
    await expect(main.getByTestId("me-tasks-section")).toHaveCount(0);

    await page.goto("/mobile/dashboard");
    await expect(mobileSignedInChrome(page)).toBeVisible({ timeout: 30000 });
    await expect(page.locator("main").getByTestId("home-tasks-section")).toHaveCount(0);
  });

  // ChurchAppsSupport#1708: a task assigned to one of the member's groups is listed, and the group opens on its members.
  test("a group task links to the group's members", async ({ page }) => {
    const created = await (await ctx.post(`${API}/doing/tasks`, {
      headers,
      data: [{ title: "Plan the worship rehearsal schedule", status: "Open", assignedToType: "group", assignedToId: "GRP00000001", assignedToLabel: "Sunday Morning Service", createdByType: "person", createdById: "PER00000027", createdByLabel: "Michael Davis" }]
    })).json();
    const groupTaskId = created[0].id;
    try {
      await page.goto("/mobile/myTasks");
      await expect(mobileSignedInChrome(page)).toBeVisible({ timeout: 30000 });
      const row = page.getByRole("region", { name: "Tasks", exact: true }).getByTestId("task-row-task").filter({ hasText: "Plan the worship rehearsal schedule" });
      await expect(row).toBeVisible({ timeout: 20000 });
      await expect(row).toContainText("Sunday Morning Service");

      await row.click();
      const sheet = page.getByRole("dialog");
      await expect(sheet.getByText("Assigned to", { exact: true })).toBeVisible({ timeout: 15000 });
      const groupLink = sheet.getByTestId("task-assigned-group");
      await expect(groupLink).toHaveText("Sunday Morning Service");
      await expect(groupLink).toHaveAttribute("href", "/mobile/groups/GRP00000001?view=members");

      await groupLink.click();
      await expect(page).toHaveURL(/\/mobile\/groups\/GRP00000001\?view=members/, { timeout: 30000 });
      await expect(page.getByRole("link", { name: /John Smith/ }).last()).toBeVisible({ timeout: 20000 });
    } finally {
      const task = await (await ctx.get(`${API}/doing/tasks/${groupTaskId}`, { headers, maxRetries: 1 })).json();
      await ctx.post(`${API}/doing/tasks`, { headers, data: [{ ...task, status: "Closed", dateClosed: new Date().toISOString() }] });
    }
  });

  // ChurchAppsSupport#1710: a task about a group links the group to its members, as an assigned group does.
  test("a task about a group links to the group's members", async ({ page }) => {
    const created = await (await ctx.post(`${API}/doing/tasks`, {
      headers,
      data: [{ title: "Share the service rehearsal plan", status: "Open", assignedToType: "person", assignedToId: DEMO_PERSON, assignedToLabel: "Demo User", createdByType: "person", createdById: "PER00000027", createdByLabel: "Michael Davis", associatedWithType: "group", associatedWithId: "GRP00000001", associatedWithLabel: "Sunday Morning Service" }]
    })).json();
    const aboutTaskId = created[0].id;
    try {
      await page.goto("/mobile/myTasks");
      await expect(mobileSignedInChrome(page)).toBeVisible({ timeout: 30000 });
      const row = page.getByRole("region", { name: "Tasks", exact: true }).getByTestId("task-row-task").filter({ hasText: "Share the service rehearsal plan" });
      await expect(row).toBeVisible({ timeout: 20000 });

      await row.click();
      const sheet = page.getByRole("dialog");
      await expect(sheet.getByText("About", { exact: true })).toBeVisible({ timeout: 15000 });
      const groupLink = sheet.getByTestId("task-associated-group");
      await expect(groupLink).toHaveText("Sunday Morning Service");
      await expect(groupLink).toHaveAttribute("href", "/mobile/groups/GRP00000001?view=members");

      await groupLink.click();
      await expect(page).toHaveURL(/\/mobile\/groups\/GRP00000001\?view=members/, { timeout: 30000 });
      await expect(page.getByRole("link", { name: /John Smith/ }).last()).toBeVisible({ timeout: 20000 });
    } finally {
      const task = await (await ctx.get(`${API}/doing/tasks/${aboutTaskId}`, { headers, maxRetries: 1 })).json();
      await ctx.post(`${API}/doing/tasks`, { headers, data: [{ ...task, status: "Closed", dateClosed: new Date().toISOString() }] });
    }
  });

  // ChurchAppsSupport#1735: a note notification on a task the member created for someone else opens it in B1 Admin, not an empty My Tasks.
  test("a task deep link the member only created hands off to B1 Admin", async ({ page }) => {
    const created = await (await ctx.post(`${API}/doing/tasks`, {
      headers,
      data: [{ title: "Follow up with Donald Clark on ushers", status: "Open", assignedToType: "person", assignedToId: "PER00000027", assignedToLabel: "Michael Davis", createdByType: "person", createdById: DEMO_PERSON, createdByLabel: "Demo User", associatedWithType: "person", associatedWithId: "PER00000080", associatedWithLabel: "Donald Clark" }]
    })).json();
    const othersTaskId = created[0].id;
    // B1 Admin is not running under test; answer its sign-in page so the handoff can land.
    await page.route((url) => url.pathname.endsWith("/login") && url.searchParams.get("returnUrl") === `/serving/tasks/${othersTaskId}`, (route) => route.fulfill({ contentType: "text/html", body: "<h1>B1 Admin</h1>" }));
    try {
      await page.goto(`/mobile/myTasks?task=${othersTaskId}`);
      await expect.poll(() => {
        const url = new URL(page.url());
        return url.pathname.endsWith("/login") ? `${url.searchParams.get("churchId")} ${url.searchParams.get("returnUrl")}` : "";
      }, { timeout: 30000 }).toBe(`CHU00000001 /serving/tasks/${othersTaskId}`);
      await expect(page.getByRole("heading", { name: "B1 Admin" })).toBeVisible();
    } finally {
      const task = await (await ctx.get(`${API}/doing/tasks/${othersTaskId}`, { headers, maxRetries: 1 })).json();
      await ctx.post(`${API}/doing/tasks`, { headers, data: [{ ...task, status: "Closed", dateClosed: new Date().toISOString() }] });
    }
  });

  // ChurchAppsSupport#1806: the "Open card" email link for a card assigned to someone else opens the card in the app.
  test("a card deep link for someone else's card opens it in the app", async ({ page }) => {
    const card = await (await ctx.post(`${API}/doing/tasks/addToWorkflow`, {
      headers,
      data: { workflowId: "WFL00000002", stepId: "WFS00000005", associatedWith: { type: "person", id: "PER00000080", label: "Donald Clark" } }
    })).json();
    const othersCardId = card.id;
    await ctx.post(`${API}/doing/tasks/${othersCardId}/reassign`, { headers, data: { assignedToType: "person", assignedToId: "PER00000027", assignedToLabel: "Michael Davis" } });
    let leftForAdmin = false;
    await page.route((url) => url.pathname.endsWith("/login") && !!url.searchParams.get("returnUrl"), (route) => { leftForAdmin = true; return route.fulfill({ contentType: "text/html", body: "<h1>B1 Admin</h1>" }); });
    try {
      await page.goto(`/mobile/myTasks?task=${othersCardId}`);
      await expect(mobileSignedInChrome(page)).toBeVisible({ timeout: 30000 });
      const sheet = page.getByRole("dialog");
      await expect(sheet.getByRole("heading", { name: "Donald Clark" })).toBeVisible({ timeout: 30000 });
      await expect(sheet.getByText("Assigned to", { exact: true })).toBeVisible();
      await expect(sheet.getByText("Michael Davis", { exact: true })).toBeVisible();
      await expect(page.getByText("Nothing is assigned to you right now.")).toHaveCount(0);
      expect(leftForAdmin).toBe(false);
      await expect(page).toHaveURL(/\/mobile\/myTasks/);
    } finally {
      await ctx.post(`${API}/doing/tasks/${othersCardId}/remove`, { headers, data: {} });
    }
  });

  // ChurchAppsSupport#1635: tapping a "New Assignment" notification did nothing.
  test("a task assignment notification opens the task", async ({ page }) => {
    const marker = `New Assignment: Call Donald Clark about ushers ${Date.now()}`;
    expect((await ctx.post(`${API}/messaging/notifications/create`, { headers: messagingHeaders, data: { peopleIds: [DEMO_PERSON], contentType: "task", contentId: taskId, message: marker } })).ok()).toBeTruthy();
    try {
      await page.goto("/mobile/notifications");
      const row = page.locator("main").getByText(marker).first();
      await expect(row).toBeVisible({ timeout: 30000 });
      await row.click();
      await expect(page).toHaveURL(/\/mobile\/myTasks\?task=/, { timeout: 30000 });
      await expect(page.getByRole("dialog").getByText("Michael Davis", { exact: true })).toBeVisible({ timeout: 20000 });
    } finally {
      const mine: any[] = await (await ctx.get(`${API}/messaging/notifications/my`, { headers: messagingHeaders })).json().catch(() => []);
      for (const n of Array.isArray(mine) ? mine : []) {
        if (n.message === marker) await ctx.delete(`${API}/messaging/notifications/CHU00000001/${n.id}`, { headers: messagingHeaders }).catch(() => {});
      }
    }
  });
});
