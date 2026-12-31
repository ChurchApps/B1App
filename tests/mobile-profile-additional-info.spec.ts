import { test, expect, type Page } from "@playwright/test";
import { getApi, apiCall, membershipUrl, doingUrl, type ApiHandle } from "./helpers/api";
import { DEMO_CHURCH } from "./helpers/fixtures";

// ChurchAppsSupport#1905: a church can show its own custom fields on a member's profile, view-only or editable, by
// marking them "memberApp" in a customization pack. An edit saves directly, or goes to staff when the church has a
// Directory Approval Group.
const DEMO_PERSON_ID = "PER00000082";
const CHILD_ID = "PER00000084";
const APPROVAL_GROUP_ID = "GRP00000001";
const PACK_ID = "e2e-profile-info";

test.describe.configure({ mode: "serial" });

interface Setting { id?: string; churchId?: string; keyName: string; value?: string; public?: number }
interface TaskRow { id: string; data?: string }

test.describe("Mobile profile additional info", () => {
  let api: ApiHandle;
  let doing: ApiHandle;
  let previousSetting: Setting | undefined;

  const loadSetting = async () => ((await (await apiCall(api, "get", membershipUrl("/settings"))).json()) as Setting[]).find((s) => s.keyName === "directoryApprovalGroupId");
  const saveSetting = async (value: string) => {
    const existing = await loadSetting();
    const res = await apiCall(api, "post", membershipUrl("/settings"), [{ ...(existing || { churchId: DEMO_CHURCH.ID, keyName: "directoryApprovalGroupId", public: 1 }), value }]);
    expect(res.ok()).toBeTruthy();
  };
  const openRequests = async () => ((await (await apiCall(doing, "get", doingUrl("/tasks/directoryUpdate/" + DEMO_PERSON_ID))).json()) as TaskRow[]) || [];
  const clearRequests = async () => { for (const t of await openRequests()) await apiCall(doing, "delete", doingUrl("/tasks/" + t.id)); };

  const deletePack = async () => {
    await apiCall(api, "delete", membershipUrl("/customizations/" + PACK_ID));
    const fields = (await (await apiCall(api, "get", membershipUrl("/customfields?includeArchived=true"))).json()) as { id: string; packId?: string }[];
    for (const f of fields.filter((x) => x.packId === PACK_ID)) await apiCall(api, "delete", membershipUrl(`/customfields/${f.id}?purge=true`));
  };
  const setValues = async (values: Record<string, string>) => {
    const res = await apiCall(api, "post", membershipUrl("/customfieldvalues"), Object.entries(values).map(([fieldKey, value]) => ({ entityType: "person", entityId: DEMO_PERSON_ID, fieldKey, value })));
    expect(res.ok()).toBeTruthy();
  };
  const storedValues = async () => {
    const rows = (await (await apiCall(api, "get", membershipUrl("/customfieldvalues/person/" + DEMO_PERSON_ID))).json()) as { fieldKey: string; value: string }[];
    return Object.fromEntries(rows.map((r) => [r.fieldKey, r.value]));
  };

  // The mobile query cache is persisted; drop it so the page reads the server.
  const openProfile = async (page: Page, path = "/mobile/profileEdit") => {
    await page.goto(path);
    await page.evaluate(async () => {
      for (const db of await indexedDB.databases()) if (db.name) indexedDB.deleteDatabase(db.name);
    });
    await page.reload();
    await expect(page.locator("main").getByRole("heading", { name: "Contact", exact: true })).toBeVisible({ timeout: 30000 });
  };
  const section = (page: Page) => page.locator("main section").filter({ has: page.getByRole("heading", { name: "Additional info", exact: true }) });

  test.beforeAll(async () => {
    api = await getApi("demo", "MembershipApi");
    doing = await getApi("demo", "DoingApi");
    previousSetting = await loadSetting();
    await saveSetting("");
    await deletePack();
    const manifest = {
      engine: 1,
      id: PACK_ID,
      name: "E2E profile info",
      objects: {
        person: {
          fields: [
            { key: "e2e_skills", label: "Skills", type: "multiSelect", choices: ["Sound", "Greeting", "Nursery"], memberApp: "edit" },
            { key: "e2e_size", label: "Shirt Size", type: "select", choices: ["Small", "Medium", "Large"], memberApp: "edit" },
            { key: "e2e_link", label: "Portfolio", type: "url", memberApp: "edit" },
            { key: "e2e_oriented", label: "Orientation Completed", type: "date", memberApp: "view" },
            { key: "e2e_notes", label: "Staff Notes", type: "text" }
          ]
        }
      }
    };
    const published = await apiCall(api, "post", membershipUrl("/customizations/publish"), { manifest });
    expect(published.status(), await published.text()).toBe(200);
    await setValues({ e2e_oriented: "2026-02-01", e2e_size: "Small", e2e_notes: "For staff only" });
  });

  test.afterAll(async () => {
    await clearRequests();
    await saveSetting(previousSetting?.value || "");
    await deletePack();
    await api.request.dispose();
    await doing.request.dispose();
  });

  test("shows the marked fields and saves an edit directly", async ({ page }) => {
    await openProfile(page);
    const info = section(page);
    await expect(info).toContainText("Orientation Completed", { timeout: 30000 });
    await expect(info).toContainText("2026-02-01");
    await expect(info).toContainText("Small");
    await expect(page.locator("main")).not.toContainText("Staff Notes");

    await page.getByTestId("profile-edit-custom").click();
    const sheet = page.getByRole("dialog", { name: "Additional info" });
    await expect(sheet.getByTestId("profile-custom-e2e_oriented")).toHaveCount(0);
    await sheet.getByTestId("profile-custom-e2e_size").click();
    await page.getByRole("option", { name: "Medium" }).click();
    await sheet.getByTestId("profile-custom-e2e_skills").click();
    await page.getByRole("option", { name: "Sound" }).click();
    await page.getByRole("option", { name: "Nursery" }).click();
    await page.keyboard.press("Escape");

    // A link the Api would refuse is caught before saving.
    const save = sheet.getByRole("button", { name: "Save Changes" });
    await sheet.getByTestId("profile-custom-e2e_link").fill("example.com");
    await expect(sheet).toContainText("Enter a link that starts with https://");
    await expect(save).toBeDisabled();
    await sheet.getByTestId("profile-custom-e2e_link").fill("https://example.com/me");

    await save.click();
    await expect(page.getByText("Your changes have been saved.")).toBeVisible({ timeout: 15000 });
    expect(await storedValues()).toMatchObject({ e2e_size: "Medium", e2e_skills: "[\"Sound\",\"Nursery\"]", e2e_link: "https://example.com/me", e2e_oriented: "2026-02-01" });

    await openProfile(page);
    await expect(section(page)).toContainText("Sound, Nursery", { timeout: 30000 });
    await expect(section(page)).toContainText("Medium");
  });

  test("an unsaved edit asks before it is discarded", async ({ page }) => {
    await openProfile(page);
    await page.getByTestId("profile-edit-custom").click({ timeout: 30000 });
    const sheet = page.getByRole("dialog", { name: "Additional info" });
    await sheet.getByTestId("profile-custom-e2e_link").fill("https://example.com/other");
    await sheet.getByRole("button", { name: "Cancel" }).click();
    await page.getByTestId("confirm-discard-changes").click();
    await expect(sheet).toBeHidden();
    await expect(section(page)).not.toContainText("https://example.com/other");
  });

  test("goes to staff when the church reviews profile changes", async ({ page }) => {
    await saveSetting(APPROVAL_GROUP_ID);
    await setValues({ e2e_size: "Small" });
    await clearRequests();
    await openProfile(page);
    await page.getByTestId("profile-edit-custom").click({ timeout: 30000 });
    const sheet = page.getByRole("dialog", { name: "Additional info" });
    await sheet.getByTestId("profile-custom-e2e_size").click();
    await page.getByRole("option", { name: "Large" }).click();
    await sheet.getByRole("button", { name: "Submit for Approval" }).click();
    await expect(page.getByText("Your changes have been submitted for approval.")).toBeVisible({ timeout: 15000 });

    const [task] = await openRequests();
    expect(JSON.parse(task.data || "[]")).toEqual([{ field: "custom.e2e_size", label: "Shirt Size", value: "Large" }]);
    expect(await storedValues()).toMatchObject({ e2e_size: "Small" });
  });

  test("is not offered for a child in the household", async ({ page }) => {
    await saveSetting(APPROVAL_GROUP_ID);
    await openProfile(page, "/mobile/profileEdit?personId=" + CHILD_ID);
    await expect(page.locator("main")).toContainText("Changes for this family member go to church staff for approval.", { timeout: 30000 });
    await expect(page.getByTestId("profile-edit-custom")).toHaveCount(0);
  });
});
