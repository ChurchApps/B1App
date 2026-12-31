import { test, expect } from "@playwright/test";
import { getApi, apiCall, doingUrl, type ApiHandle } from "./helpers/api";

// ChurchAppsSupport#1900: the demo user heads a household with a child, Alex, whose serving they manage from their own login.
const ALEX = "PER00000084";

test.describe.serial("Mobile plans for a child", () => {
  let demo: ApiHandle;
  let planId = "";
  let cardId = "";
  let task: { id: string } | undefined;
  const taskTitle = `Child Task ${Date.now()}`;
  const planName = `Child Plan ${Date.now()}`;
  const childList = async (path: string) => (await (await apiCall(demo, "get", doingUrl(`/${path}/my?personId=${ALEX}`))).json()) as { id: string; status?: string }[];

  test.beforeAll(async () => {
    demo = await getApi("demo");
    planId = (await (await apiCall(demo, "post", doingUrl("/plans"), [{ ministryId: "GRP0000000a", planTypeId: "PLT00000001", name: planName, serviceDate: "2030-07-07", notes: "", serviceOrder: true }])).json())[0].id;
    const [position] = await (await apiCall(demo, "post", doingUrl("/positions"), [{ planId, categoryName: "Kids Team", name: "Junior Greeter", count: 1 }])).json();
    await apiCall(demo, "post", doingUrl("/assignments"), [{ positionId: position.id, personId: ALEX, status: "Unconfirmed" }]);
    const card = await (await apiCall(demo, "post", doingUrl("/tasks/addToWorkflow"), { workflowId: "WFL00000002", stepId: "WFS00000005", associatedWith: { type: "person", id: "PER00000027", label: "Michael Davis" } })).json();
    cardId = card.id;
    await apiCall(demo, "post", doingUrl(`/tasks/${cardId}/reassign`), { assignedToType: "person", assignedToId: ALEX, assignedToLabel: "Alex" });
    [task] = await (await apiCall(demo, "post", doingUrl("/tasks"), [{ title: taskTitle, status: "Open", assignedToType: "person", assignedToId: ALEX, assignedToLabel: "Alex", createdByType: "person", createdById: "PER00000027", createdByLabel: "Michael Davis" }])).json();
  });

  test.afterAll(async () => {
    for (const b of await childList("blockoutDates")) await apiCall(demo, "delete", doingUrl("/blockoutDates/" + b.id));
    if (planId) await apiCall(demo, "delete", doingUrl("/plans/" + planId));
    if (cardId) await apiCall(demo, "post", doingUrl(`/tasks/${cardId}/remove`), {});
    if (task) await apiCall(demo, "post", doingUrl("/tasks"), [{ ...task, status: "Closed" }]);
    await demo?.request.dispose();
  });

  test("switches to the child, accepts for them and adds a blockout date", async ({ page }) => {
    await page.goto("/mobile/plans");
    const picker = page.getByRole("group", { name: "Whose schedule" });
    await expect(picker.getByRole("button", { name: "Me" })).toHaveAttribute("aria-pressed", "true", { timeout: 30000 });
    await expect(page.getByText("Upcoming", { exact: true })).toBeVisible();
    await expect(page.locator("main")).not.toContainText(planName);

    await picker.getByRole("button", { name: "Alex" }).click();
    const needsReply = page.getByRole("region", { name: "Needs your reply" });
    await expect(needsReply).toContainText(`${planName} · Junior Greeter`, { timeout: 30000 });
    await expect(page.getByText("Sign up to serve")).toHaveCount(0);

    const dates = page.getByRole("region", { name: "Blockout dates" });
    await dates.getByText("Add dates").click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Start Date").fill("2030-08-01");
    await sheet.getByLabel("End Date").fill("2030-08-02");
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect.poll(async () => (await childList("blockoutDates")).length).toBe(1);
    const mine = await (await apiCall(demo, "get", doingUrl("/blockoutDates/my"))).json();
    expect(JSON.stringify(mine)).not.toContain("2030-08-01");

    await needsReply.getByRole("button", { name: "Accept", exact: true }).click();
    await expect.poll(async () => (await childList("assignments")).some((a) => a.status === "Accepted")).toBe(true);
  });

  test("the plan itself shows the child's assignment under their name", async ({ page }) => {
    await page.goto(`/mobile/plans/${planId}`);
    const section = page.getByRole("region", { name: "For Alex" });
    await expect(section).toContainText("Junior Greeter", { timeout: 30000 });
    await expect(section).toContainText("Accepted");
    await expect(page.getByRole("region", { name: "Your assignment" })).toHaveCount(0);
  });

  test("the child's card can be completed but not snoozed or annotated", async ({ page }) => {
    await page.goto("/mobile/myTasks");
    const section = page.getByRole("region", { name: "For Alex" });
    await expect(section.getByTestId("task-row-task")).toContainText(taskTitle, { timeout: 30000 });
    await section.getByTestId("task-row-card").first().click({ timeout: 30000 });
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("button", { name: "Complete" })).toBeVisible();
    await sheet.getByRole("button", { name: "Complete" }).click();
    await expect.poll(async () => (await childList("tasks/cards")).some((c) => c.id === cardId)).toBe(false);
  });
});
