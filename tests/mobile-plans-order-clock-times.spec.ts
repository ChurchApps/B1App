import { test, expect, type Page } from "@playwright/test";
import { getApi, apiCall, doingUrl, type ApiHandle } from "./helpers/api";

// The member app's Order of Service shows the time of day beside each item, counted from the plan's
// service time, the same as B1 Admin. Each test seeds its own plan so the shared demo plans are untouched.
test.describe("Mobile plan order of service clock times", () => {
  test.describe.configure({ mode: "serial" });

  let demo: ApiHandle;
  const planIds: string[] = [];
  let planId = "";
  let songId = "";
  let earlyStart = "";
  let lateStart = "";

  // Same formatting the app uses (en-US browser locale, same machine time zone as this runner).
  const clock = (start: string, secs: number) => {
    const d = new Date(start);
    d.setSeconds(d.getSeconds() + secs);
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  };

  const createPlan = async (name: string) => {
    const plan = await (await apiCall(demo, "post", doingUrl("/plans"), [{ ministryId: "GRP0000000a", planTypeId: "PLT00000001", name: `${name} ${Date.now()}`, serviceDate: "2030-06-02", notes: "", serviceOrder: true }])).json();
    const id = plan[0].id as string;
    planIds.push(id);
    const header = await (await apiCall(demo, "post", doingUrl("/planItems"), [{ planId: id, sort: 1, itemType: "header", label: "Opening" }])).json();
    const children = await (await apiCall(demo, "post", doingUrl("/planItems"), [
      { planId: id, parentId: header[0].id, sort: 1, itemType: "item", label: "Clock Welcome", seconds: 240 },
      { planId: id, parentId: header[0].id, sort: 2, itemType: "item", label: "Clock Song", seconds: 300 },
      { planId: id, parentId: header[0].id, sort: 3, itemType: "item", label: "Clock Prayer", seconds: 120 }
    ])).json();
    return { id, songId: (children as { id: string; label: string }[]).find((c) => c.label === "Clock Song")!.id as string };
  };

  const addTime = async (id: string, displayName: string, hour: number) => {
    const start = new Date(2030, 5, 2, hour, 0, 0);
    const end = new Date(2030, 5, 2, hour + 1, 0, 0);
    const saved = await (await apiCall(demo, "post", doingUrl("/times"), [{ planId: id, displayName, startTime: start, endTime: end, teams: "", serviceTimeType: "service" }])).json();
    return saved[0].id as string;
  };

  const startOf = async (id: string, timeId: string) => {
    const times: { id: string; startTime: string }[] = await (await apiCall(demo, "get", doingUrl("/times/plan/" + id))).json();
    return times.find((t) => t.id === timeId)!.startTime;
  };

  const timeCell = (page: Page, label: string) => page.locator(".kit-row").filter({ hasText: label }).locator("> span").first();

  const expectTimes = async (page: Page, welcome: string, song: string, prayer: string) => {
    await expect(timeCell(page, "Clock Welcome")).toHaveText(welcome, { timeout: 15000 });
    await expect(timeCell(page, "Clock Song")).toHaveText(song);
    await expect(timeCell(page, "Clock Prayer")).toHaveText(prayer);
  };

  test.beforeAll(async () => {
    demo = await getApi("demo");
    const created = await createPlan("Clock Times");
    planId = created.id;
    songId = created.songId;
    const earlyId = await addTime(planId, "Early Service", 9);
    earlyStart = await startOf(planId, earlyId);
  });

  test.afterAll(async () => {
    for (const id of planIds) await apiCall(demo, "delete", doingUrl("/plans/" + id));
    await demo?.request.dispose();
  });

  test("a plan with one service time shows the time of day beside each item", async ({ page }) => {
    await page.goto(`/mobile/plans/${planId}?view=order`);
    await expectTimes(page, clock(earlyStart, 0), clock(earlyStart, 240), clock(earlyStart, 540));
    await expect(page.getByRole("group", { name: "Viewing as" })).toHaveCount(0);
  });

  test("the plan page teaser uses clock times too", async ({ page }) => {
    await page.goto(`/mobile/plans/${planId}`);
    await expect(timeCell(page, "Clock Welcome")).toHaveText(clock(earlyStart, 0), { timeout: 15000 });
    await expect(timeCell(page, "Clock Prayer")).toHaveText(clock(earlyStart, 540));
  });

  test("a plan with two services offers Viewing as, skips excluded items, and has Run Times", async ({ page }) => {
    const lateId = await addTime(planId, "Late Service", 11);
    lateStart = await startOf(planId, lateId);
    await apiCall(demo, "post", doingUrl("/planItemTimes"), [{ planItemId: songId, timeId: lateId, excluded: true }]);

    await page.goto(`/mobile/plans/${planId}?view=order`);
    const viewingAs = page.getByRole("group", { name: "Viewing as" });
    await expect(viewingAs).toBeVisible({ timeout: 15000 });
    // Opens on the earliest service, where nothing is excluded.
    await expect(viewingAs.getByRole("button", { name: /Early Service/ })).toHaveAttribute("aria-pressed", "true");
    await expectTimes(page, clock(earlyStart, 0), clock(earlyStart, 240), clock(earlyStart, 540));

    await viewingAs.getByRole("button", { name: /Late Service/ }).click();
    await expect(timeCell(page, "Clock Welcome")).toHaveText(clock(lateStart, 0));
    await expect(page.getByText("Clock Song", { exact: true })).toHaveCount(0);
    await expect(timeCell(page, "Clock Prayer")).toHaveText(clock(lateStart, 240));

    await viewingAs.getByRole("button", { name: "Run Times" }).click();
    await expect(timeCell(page, "Clock Prayer")).toHaveText("4:00");
    await expect(page.getByText("Clock Song", { exact: true })).toHaveCount(0);
  });

  test("a plan with no service time keeps the run times", async ({ page }) => {
    const plain = await createPlan("No Times");
    await page.goto(`/mobile/plans/${plain.id}?view=order`);
    await expectTimes(page, "0:00", "4:00", "9:00");
    await expect(page.getByRole("group", { name: "Viewing as" })).toHaveCount(0);
  });
});
