import { apiCall, getApi, membershipUrl, type ApiHandle } from "./helpers/api";
import { test, expect } from "@playwright/test";
import { mobileLogoutButton } from "./helpers/mobile";

// The pickup-code and stale-group-link cases both check Emma in and clear her visits, so run this file in order on one worker.
test.describe.configure({ mode: "default" });

test.describe("Mobile checkin", () => {
  test("checkin page loads with logged-in chrome", async ({ page }) => {
    await page.goto("/mobile/checkin");
    await expect(mobileLogoutButton(page)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Check-in" })).toBeVisible({ timeout: 30000 });
  });

  test("legacy /mobile/service slug routes to checkin", async ({ page }) => {
    await page.goto("/mobile/service");
    await expect(mobileLogoutButton(page)).toBeVisible();
  });

  test("Step 1 lists seeded services (Sunday Morning, Sunday Evening, Wednesday)", async ({ page }) => {
    await page.goto("/mobile/checkin");
    const main = page.locator("main");
    await expect(main).toContainText(/Sunday Morning Service/i, { timeout: 30000 });
  });

  test("each seeded service has a clickable selector for Step 1", async ({ page }) => {
    // Test button presence; click→API→next-step is hard to seed deterministically across timezones.
    await page.goto("/mobile/checkin");
    await expect(page.locator("main")).toContainText(/Sunday Morning Service/i, { timeout: 30000 });
    await expect(
      page.locator('[data-testid="select-service-SER00000001-button"]')
    ).toBeVisible();
    await expect(
      page.locator('[data-testid="select-service-SER00000002-button"]')
    ).toBeVisible();
    await expect(
      page.locator('[data-testid="select-service-SER00000003-button"]')
    ).toBeVisible();
  });
});

test.describe("Mobile checkin wayfinding", () => {
  test("step indicator names the current step", async ({ page }) => {
    await page.goto("/mobile/checkin");
    await expect(page.getByTestId("checkin-step-indicator")).toHaveText(/Step 1 of 3 · Service/i, { timeout: 30000 });
  });

  test("signed-out Sign In returns to check-in after login", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/mobile/checkin");
    const cta = page.locator("main").getByRole("link", { name: /Sign In/i }).first();
    await expect(cta).toBeVisible({ timeout: 30000 });
    await expect(cta).toHaveAttribute("href", "/mobile/login?returnUrl=/mobile/checkin");
  });
});

const ATTENDANCE = (process.env.API_BASE || "http://localhost:8084") + "/attendance";
const EMMA = "PER00000085";
const SERVICE = "SER00000001";
const SERVICE_TIME = "SST00000001";
const checkinUrl = `${ATTENDANCE}/visits/checkin?serviceId=${SERVICE}&peopleIds=${EMMA}`;
let attendance: ApiHandle;

test.beforeAll(async () => {
  attendance = await getApi("demo", "AttendanceApi");
});

test.afterAll(async () => {
  await attendance?.request.dispose();
});

interface Visit {
  id?: string;
  serviceId: string;
  securityCode?: string;
  checkinTime?: string;
}

async function readVisits(url: string): Promise<Visit[]> {
  const response = await apiCall(attendance, "get", url);
  expect(response.ok()).toBeTruthy();
  return response.json();
}

async function clearTodaysVisits() {
  const active = (await readVisits(checkinUrl)).find((visit) => visit.securityCode);
  if (!active) return;
  const visits = await readVisits(`${ATTENDANCE}/visits?personId=${EMMA}`);
  for (const visit of visits) {
    if (visit.id && visit.serviceId === SERVICE && visit.securityCode === active.securityCode && visit.checkinTime === active.checkinTime) {
      const response = await apiCall(attendance, "delete", `${ATTENDANCE}/visits/${visit.id}`);
      expect(response.ok()).toBeTruthy();
    }
  }
}

async function checkInEmma(groupId = "GRP00000009") {
  await clearTodaysVisits();
  const visit = { personId: EMMA, serviceId: SERVICE, visitSessions: [{ session: { serviceTimeId: SERVICE_TIME, groupId } }] };
  const response = await apiCall(attendance, "post", checkinUrl + "&acknowledgeWarnings=true", [visit]);
  expect(response.ok()).toBeTruthy();
  return response.json();
}

test.describe("Mobile checkin pickup code", () => {
  test.afterEach(clearTodaysVisits);

  test("a household already checked in today can show its pickup QR again", async ({ page }) => {
    const { securityCode } = await checkInEmma();
    expect(securityCode).toMatch(/^[A-Z0-9]{4}$/);

    await page.goto("/mobile/checkin");
    await page.getByTestId("select-service-" + SERVICE + "-button").click({ timeout: 30000 });
    await page.getByTestId("checkin-show-code-button").click({ timeout: 30000 });
    await expect(page.getByTestId("checkin-qr-code")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: /You're checked in/i })).toBeVisible();
    await expect(page.locator("main")).toContainText(securityCode);
  });

  // Issue #1408: someone already checked in today is marked, and checking in again asks first.
  test("a person checked in today is marked and checking in again asks first", async ({ page }) => {
    await checkInEmma();

    await page.goto("/mobile/checkin");
    await page.getByTestId("select-service-" + SERVICE + "-button").click({ timeout: 30000 });
    await expect(page.getByTestId("select-member-" + EMMA)).toContainText("Already Checked In", { timeout: 30000 });

    await page.getByTestId("checkin-submit-button").click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText(/already checked in for this service/);
    await expect(sheet.getByRole("button", { name: "Check In Again" })).toBeVisible();
    await sheet.getByRole("button", { name: "Cancel" }).click();
    await expect(sheet).toHaveCount(0);
  });
});

// A service time still linked to an archived group crashed mobile check-in with a client-side exception.
test.describe("Mobile checkin with a stale group link", () => {
  let membership: ApiHandle;
  let groupId = "";
  let linkId = "";

  test.beforeAll(async () => {
    membership = await getApi("demo", "MembershipApi");
    const group = { categoryName: "Children", name: "Zacchaeus Archived Room", trackAttendance: true, archived: true };
    const groups = await (await apiCall(membership, "post", membershipUrl("/groups"), [group])).json();
    groupId = groups[0].id;
    const links = await (await apiCall(attendance, "post", ATTENDANCE + "/groupservicetimes", [{ groupId, serviceTimeId: SERVICE_TIME }])).json();
    linkId = links[0].id;
    await checkInEmma(groupId);
  });

  test.afterAll(async () => {
    await clearTodaysVisits();
    if (linkId) await apiCall(attendance, "delete", ATTENDANCE + "/groupservicetimes/" + linkId);
    if (groupId) await apiCall(membership, "delete", membershipUrl("/groups/" + groupId));
    await membership?.request.dispose();
  });

  test("the household step still renders when a service time links to an archived group", async ({ page }) => {
    await page.goto("/mobile/checkin");
    await page.getByTestId("select-service-" + SERVICE + "-button").click({ timeout: 30000 });
    await expect(page.getByTestId("checkin-submit-button")).toBeVisible({ timeout: 30000 });
    await expect(page.getByText(/Application error/i)).toHaveCount(0);
  });
});

test.describe("Mobile checkin schedule", () => {
  let serviceId = "";

  test.beforeAll(async () => {
    const service = { campusId: "CAM00000001", name: "Zacchaeus Scheduled Service" };
    const services = await (await apiCall(attendance, "post", ATTENDANCE + "/services", [service])).json();
    serviceId = services[0].id;
    // A day three days from now, so its 9:00-10:00 check-in window is never open while this runs.
    const closedDay = (new Date().getDay() + 3) % 7;
    const time = { serviceId, name: "Zacchaeus Closed Time", dayOfWeek: closedDay, startTime: "09:00", endTime: "10:00", checkinOpenMinutes: 0, checkinCloseMinutes: 0 };
    await apiCall(attendance, "post", ATTENDANCE + "/servicetimes", [time]);
  });

  test.afterAll(async () => {
    if (!serviceId) return;
    const times = await (await apiCall(attendance, "get", ATTENDANCE + "/servicetimes?serviceId=" + serviceId)).json();
    for (const time of times) await apiCall(attendance, "delete", ATTENDANCE + "/servicetimes/" + time.id);
    await apiCall(attendance, "delete", ATTENDANCE + "/services/" + serviceId);
  });

  test("a service whose check-in window is closed says when it opens instead of listing its times", async ({ page }) => {
    await page.goto("/mobile/checkin");
    await page.getByTestId("select-service-" + serviceId + "-button").click({ timeout: 30000 });
    await expect(page.getByTestId("checkin-not-open")).toHaveText(/^Check-in opens \w{3} 9:00\sAM\.$/, { timeout: 30000 });
    await expect(page.locator("main")).not.toContainText("Zacchaeus Closed Time");
  });
});

// Issue #1449: a room short on volunteers used to read as a connection error.
test.describe("Mobile checkin volunteer ratio", () => {
  test("check-in into a room short on volunteers names the room instead of blaming the connection", async ({ page }) => {
    await clearTodaysVisits();
    try {
      // Elementary (K-2) seeds volunteerRatio 5 / minVolunteers 1 with no volunteers checked in, so the Api answers 409 ratio.
      await page.goto("/mobile/checkin");
      await page.getByTestId("select-service-" + SERVICE + "-button").click({ timeout: 30000 });
      await page.getByTestId("select-member-" + EMMA).click({ timeout: 30000 });
      await page.getByTestId("service-time-SST00000001").click();
      await page.getByText("Elementary (K-2)", { exact: true }).click({ timeout: 30000 });
      const [resp] = await Promise.all([
        page.waitForResponse((r) => r.url().includes("/attendance/visits/checkin") && r.request().method() === "POST"),
        page.getByTestId("checkin-submit-button").click({ timeout: 30000 })
      ]);
      expect(resp.status()).toBe(409);
      expect((await resp.json()).error).toBe("ratio");
      const main = page.locator("main");
      await expect(main).toContainText("Elementary (K-2) doesn't have enough volunteers", { timeout: 15000 });
      await expect(main).not.toContainText("check your connection");
    } finally {
      await clearTodaysVisits();
    }
  });
});
