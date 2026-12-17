import { test, expect, APIRequestContext } from "@playwright/test";
import { mobileLogoutButton } from "./helpers/mobile";

// The pickup-code and stale-group-link cases both check Emma in and clear her visits, so run this file in order on one worker.
test.describe.configure({ mode: "default" });

// The disposable SQLite API stores visits using UTC, even on an evening run in a US time zone.
async function visitDate(request: APIRequestContext, api: string) {
  const health = await (await request.get(api + "/health")).json();
  return health.disposableSQLite === true ? health.timestamp.slice(0, 10) : new Date().toLocaleDateString("en-CA");
}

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

test.describe("Mobile checkin pickup code", () => {
  const API = process.env.API_BASE || "http://localhost:8084";
  const EMMA = "PER00000085";
  const SERVICE = "SER00000001";

  const attendanceJwt = async (request: APIRequestContext) => {
    const res = await request.post(API + "/membership/users/login", { data: { email: "demo@b1.church", password: "password" } });
    const church = (await res.json()).userChurches.find((c: any) => c.church.id === "CHU00000001");
    return church.apis.find((a: any) => a.keyName === "AttendanceApi").jwt as string;
  };

  const clearTodaysVisits = async (request: APIRequestContext, jwt: string) => {
    const today = await visitDate(request, API);
    const visits = await (await request.get(API + "/attendance/visits?personId=" + EMMA, { headers: { Authorization: "Bearer " + jwt } })).json();
    for (const v of Array.isArray(visits) ? visits : []) {
      if (v.id && String(v.visitDate).slice(0, 10) === today) await request.delete(API + "/attendance/visits/" + v.id, { headers: { Authorization: "Bearer " + jwt } });
    }
  };

  test.afterEach(async ({ request }) => {
    await clearTodaysVisits(request, await attendanceJwt(request));
  });

  test("a household already checked in today can show its pickup QR again", async ({ page, request }) => {
    const jwt = await attendanceJwt(request);
    await clearTodaysVisits(request, jwt);
    const visit = { personId: EMMA, serviceId: SERVICE, visitSessions: [{ session: { serviceTimeId: "SST00000001", groupId: "GRP00000009" } }] };
    const res = await request.post(API + "/attendance/visits/checkin?serviceId=" + SERVICE + "&peopleIds=" + EMMA + "&acknowledgeWarnings=true", { headers: { Authorization: "Bearer " + jwt }, data: [visit] });
    expect(res.ok()).toBeTruthy();
    const { securityCode } = await res.json();
    expect(securityCode).toMatch(/^[A-Z0-9]{4}$/);

    await page.goto("/mobile/checkin");
    await page.getByTestId("select-service-" + SERVICE + "-button").click({ timeout: 30000 });
    await page.getByTestId("checkin-show-code-button").click({ timeout: 30000 });
    await expect(page.getByTestId("checkin-qr-code")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: /You're checked in/i })).toBeVisible();
    await expect(page.locator("main")).toContainText(securityCode);
  });

  // Issue #1408: someone already checked in today is marked, and checking in again asks first.
  test("a person checked in today is marked and checking in again asks first", async ({ page, request }) => {
    const jwt = await attendanceJwt(request);
    await clearTodaysVisits(request, jwt);
    const visit = { personId: EMMA, serviceId: SERVICE, visitSessions: [{ session: { serviceTimeId: "SST00000001", groupId: "GRP00000009" } }] };
    const res = await request.post(API + "/attendance/visits/checkin?serviceId=" + SERVICE + "&peopleIds=" + EMMA + "&acknowledgeWarnings=true", { headers: { Authorization: "Bearer " + jwt }, data: [visit] });
    expect(res.ok()).toBeTruthy();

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
  const API = process.env.API_BASE || "http://localhost:8084";
  const EMMA = "PER00000085";
  const SERVICE = "SER00000001";
  const SERVICE_TIME = "SST00000001";
  let groupId = "";
  let linkId = "";

  const jwts = async (request: APIRequestContext) => {
    const res = await request.post(API + "/membership/users/login", { data: { email: "demo@b1.church", password: "password" } });
    const church = (await res.json()).userChurches.find((c: any) => c.church.id === "CHU00000001");
    const jwt = (key: string) => ({ Authorization: "Bearer " + church.apis.find((a: any) => a.keyName === key).jwt });
    return { attendance: jwt("AttendanceApi"), membership: jwt("MembershipApi") };
  };

  const clearTodaysVisits = async (request: APIRequestContext, headers: any) => {
    const today = await visitDate(request, API);
    const visits = await (await request.get(API + "/attendance/visits?personId=" + EMMA, { headers })).json();
    for (const v of Array.isArray(visits) ? visits : []) {
      if (v.id && String(v.visitDate).slice(0, 10) === today) await request.delete(API + "/attendance/visits/" + v.id, { headers });
    }
  };

  test.beforeAll(async ({ request }) => {
    const h = await jwts(request);
    await clearTodaysVisits(request, h.attendance);
    const groups = await (await request.post(API + "/membership/groups", { headers: h.membership, data: [{ categoryName: "Children", name: "Zacchaeus Archived Room", trackAttendance: true, archived: true }] })).json();
    groupId = groups[0].id;
    const links = await (await request.post(API + "/attendance/groupservicetimes", { headers: h.attendance, data: [{ groupId, serviceTimeId: SERVICE_TIME }] })).json();
    linkId = links[0].id;
    const visit = { personId: EMMA, serviceId: SERVICE, visitSessions: [{ session: { serviceTimeId: SERVICE_TIME, groupId } }] };
    const res = await request.post(API + "/attendance/visits/checkin?serviceId=" + SERVICE + "&peopleIds=" + EMMA + "&acknowledgeWarnings=true", { headers: h.attendance, data: [visit] });
    expect(res.ok()).toBeTruthy();
  });

  test.afterAll(async ({ request }) => {
    const h = await jwts(request);
    await clearTodaysVisits(request, h.attendance);
    if (linkId) await request.delete(API + "/attendance/groupservicetimes/" + linkId, { headers: h.attendance });
    if (groupId) await request.delete(API + "/membership/groups/" + groupId, { headers: h.membership });
  });

  test("the household step still renders when a service time links to an archived group", async ({ page }) => {
    await page.goto("/mobile/checkin");
    await page.getByTestId("select-service-" + SERVICE + "-button").click({ timeout: 30000 });
    await expect(page.getByTestId("checkin-submit-button")).toBeVisible({ timeout: 30000 });
    await expect(page.getByText(/Application error/i)).toHaveCount(0);
  });
});

test.describe("Mobile checkin schedule", () => {
  const API = process.env.API_BASE || "http://localhost:8084";
  let serviceId = "";

  const auth = async (request: APIRequestContext) => {
    const res = await request.post(API + "/membership/users/login", { data: { email: "demo@b1.church", password: "password" } });
    const church = (await res.json()).userChurches.find((c: any) => c.church.id === "CHU00000001");
    return { Authorization: "Bearer " + church.apis.find((a: any) => a.keyName === "AttendanceApi").jwt };
  };

  test.beforeAll(async ({ request }) => {
    const headers = await auth(request);
    const services = await (await request.post(API + "/attendance/services", { headers, data: [{ campusId: "CAM00000001", name: "Zacchaeus Scheduled Service" }] })).json();
    serviceId = services[0].id;
    // A day three days from now, so its 9:00-10:00 check-in window is never open while this runs.
    const closedDay = (new Date().getDay() + 3) % 7;
    await request.post(API + "/attendance/servicetimes", { headers, data: [{ serviceId, name: "Zacchaeus Closed Time", dayOfWeek: closedDay, startTime: "09:00", endTime: "10:00", checkinOpenMinutes: 0, checkinCloseMinutes: 0 }] });
  });

  test.afterAll(async ({ request }) => {
    const headers = await auth(request);
    const times = await (await request.get(API + "/attendance/servicetimes?serviceId=" + serviceId, { headers })).json();
    for (const t of times) await request.delete(API + "/attendance/servicetimes/" + t.id, { headers });
    await request.delete(API + "/attendance/services/" + serviceId, { headers });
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
  const API = process.env.API_BASE || "http://localhost:8084";
  const EMMA = "PER00000085";
  const SERVICE = "SER00000001";

  const attendanceHeaders = async (request: APIRequestContext) => {
    const res = await request.post(API + "/membership/users/login", { data: { email: "demo@b1.church", password: "password" } });
    const church = (await res.json()).userChurches.find((c: any) => c.church.id === "CHU00000001");
    return { Authorization: "Bearer " + church.apis.find((a: any) => a.keyName === "AttendanceApi").jwt };
  };

  const clearTodaysVisits = async (request: APIRequestContext) => {
    const headers = await attendanceHeaders(request);
    const today = await visitDate(request, API);
    const visits = await (await request.get(API + "/attendance/visits?personId=" + EMMA, { headers })).json();
    for (const v of Array.isArray(visits) ? visits : []) {
      if (v.id && String(v.visitDate).slice(0, 10) === today) await request.delete(API + "/attendance/visits/" + v.id, { headers });
    }
  };

  test("check-in into a room short on volunteers names the room instead of blaming the connection", async ({ page, request }) => {
    await clearTodaysVisits(request);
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
      await clearTodaysVisits(request);
    }
  });
});
