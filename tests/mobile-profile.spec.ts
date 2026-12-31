import type { GenericSettingInterface, PersonInterface } from "@churchapps/helpers";
import { test, expect } from "@playwright/test";
import { mobileLogoutButton } from "./helpers/mobile";
import { getApi, apiCall, membershipUrl, type ApiHandle } from "./helpers/api";
import { DEMO_CHURCH, TEST_PHOTO } from "./helpers/fixtures";

test.describe("Mobile profile edit", () => {
  // The old Profile/Household/Account/Privacy tabs are sections of one plate; each edits in a sheet.
  test("profile screen renders every section", async ({ page }) => {
    await page.goto("/mobile/profileEdit");
    await expect(mobileLogoutButton(page)).toBeVisible();
    const main = page.locator("main");
    await expect(main.getByRole("heading", { name: "Photo & name", exact: true })).toBeVisible({ timeout: 15000 });
    await expect(main.getByRole("heading", { name: "Contact", exact: true })).toBeVisible();
    await expect(main.getByRole("heading", { name: "Household", exact: true })).toBeVisible();
    await expect(main.getByRole("heading", { name: "Account", exact: true })).toBeVisible();
    await expect(main.getByRole("heading", { name: "Privacy", exact: true })).toBeVisible();
  });

  test("profile section shows demo user content", async ({ page }) => {
    await page.goto("/mobile/profileEdit");
    await expect(mobileLogoutButton(page)).toBeVisible();
    await expect(page.locator("body")).toContainText("Demo", { timeout: 15000 });
  });

  test("Household section opens the add-family-member sheet", async ({ page }) => {
    await page.goto("/mobile/profileEdit");
    const add = page.getByTestId("profile-edit-household");
    await add.waitFor({ state: "visible", timeout: 15000 });
    await add.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText(/Add Family Member/i);
    await expect(sheet.getByRole("textbox", { name: /First Name/i })).toBeVisible();
    await sheet.getByRole("button", { name: /^Cancel$/i }).click();
    await expect(sheet).toBeHidden({ timeout: 5000 });
  });

  test("Privacy section exposes visibility controls", async ({ page }) => {
    await page.goto("/mobile/profileEdit");
    const main = page.locator("main");
    await expect(main).toContainText(/Address Visibility/i, { timeout: 15000 });
    await page.getByTestId("profile-edit-privacy").click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText(/Visibility Preferences/i, { timeout: 15000 });
    await expect(sheet).toContainText(/Address Visibility/i);
    await expect(sheet).toContainText(/Phone Visibility/i);
    await expect(sheet).toContainText(/Email Visibility/i);
  });

  test("Account section shows the sign-in email", async ({ page }) => {
    await page.goto("/mobile/profileEdit");
    await expect(page.locator("main")).toContainText(/demo@b1\.church/i, { timeout: 15000 });
    await page.getByTestId("profile-edit-account").click();
    await expect(page.getByRole("dialog")).toContainText(/Change Email/i);
  });

  test("a new email only takes effect once its emailed code is entered", async ({ page }) => {
    const sent: Record<string, unknown>[] = [];
    await page.route(/\/membership\/users\/updateEmail$/, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const body = route.request().postDataJSON();
      sent.push(body);
      await route.fulfill({ json: body.code ? { email: body.email } : { email: "demo@b1.church", codeSent: true } });
    });
    await page.goto("/mobile/profileEdit");
    await page.getByTestId("profile-edit-account").click();
    const section = page.getByRole("dialog").locator("section").filter({ has: page.getByRole("heading", { name: "Change Email", exact: true }) });
    const save = section.getByRole("button", { name: "Save", exact: true });
    await section.getByLabel("New Email", { exact: true }).fill("taylor@example.com");
    await save.click();
    const code = section.getByTestId("profile-email-code");
    await expect(code).toBeVisible();
    await expect(section).toContainText("demo@b1.church");
    await save.click();
    await expect(section).toContainText("Enter the 6-digit code we emailed you.");
    await code.fill("123456");
    await save.click();
    await expect(code).toHaveCount(0);
    await expect(section).toContainText("taylor@example.com");
    expect(sent).toEqual([{ email: "taylor@example.com" }, { email: "taylor@example.com", code: "123456" }]);
  });

  test("account changes validate before submitting and clear the saved credentials", async ({ page }) => {
    const requests: Record<string, unknown> = {};
    await page.route(/\/membership\/users\/(setDisplayName|updateEmail|updatePassword)$/, async (route) => {
      const request = route.request();
      if (request.method() === "POST") requests[request.url().split("/").pop()!] = request.postDataJSON();
      await route.fulfill({ json: {} });
    });
    await page.goto("/mobile/profileEdit");
    await page.getByTestId("profile-edit-account").click();
    const sheet = page.getByRole("dialog");
    const section = (title: string) => sheet.locator("section").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
    const save = (title: string) => section(title).getByRole("button", { name: "Save", exact: true });

    const first = sheet.getByLabel("First Name", { exact: true });
    await first.fill("  ");
    await save("Display Name").click();
    await expect(sheet).toContainText("First and last name are required.");
    expect(requests).toEqual({});
    await first.fill("  Taylor ");
    await sheet.getByLabel("Last Name", { exact: true }).fill(" Reed ");
    await save("Display Name").click();
    await expect.poll(() => requests.setDisplayName).toEqual({ firstName: "Taylor", lastName: "Reed" });

    await expect(save("Display Name")).toBeHidden();
    const email = sheet.getByLabel("New Email", { exact: true });
    await email.fill("bad-address");
    await save("Change Email").click();
    await expect(sheet).toContainText("Please enter a valid email address.");
    expect(requests.updateEmail).toBeUndefined();
    await email.fill("taylor@example.com");
    await save("Change Email").click();
    await expect(email).toHaveValue("");
    expect(requests.updateEmail).toEqual({ email: "taylor@example.com" });
    await expect(section("Change Email")).toContainText("taylor@example.com");

    const current = sheet.getByLabel("Current password", { exact: true });
    const next = sheet.getByLabel("New password", { exact: true });
    const confirm = sheet.getByLabel("Confirm password", { exact: true });
    await current.fill("current-test");
    await next.fill("new-test-input");
    await confirm.fill("mismatch");
    await save("Change Password").click();
    await expect(sheet).toContainText("Passwords do not match.");
    expect(requests.updatePassword).toBeUndefined();
    await confirm.fill("new-test-input");
    await save("Change Password").click();
    for (const input of [current, next, confirm]) await expect(input).toHaveValue("");
    expect(requests.updatePassword).toEqual({ currentPassword: "current-test", newPassword: "new-test-input" });
    await sheet.getByRole("button", { name: "Close", exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(page.locator("main")).toContainText("Taylor Reed");
    await expect(page.locator("main")).toContainText("taylor@example.com");
  });

  test("Photo & name sheet pre-fills First Name with demo user's name", async ({ page }) => {
    await page.goto("/mobile/profileEdit");
    const edit = page.getByTestId("profile-edit-name");
    await edit.waitFor({ state: "visible", timeout: 15000 });
    await edit.click();
    const firstNameInput = page.getByRole("dialog").getByRole("textbox", { name: /First Name/i }).first();
    await expect(firstNameInput).toBeVisible({ timeout: 15000 });
    await expect(firstNameInput).toHaveValue("Demo");
  });

  test("Household section lists family members from seed", async ({ page }) => {
    await page.goto("/mobile/profileEdit");
    const main = page.locator("main");
    await expect(main).toContainText(/Jane/, { timeout: 30000 });
    await expect(main).toContainText(/Alex|Emma/);
  });
});

// ChurchAppsSupport#1058: members can pick two stricter levels for their own contact info,
// "My Group Leaders and Staff" and "Staff Only", below "My Groups Only".
test.describe("Mobile profile privacy levels", () => {
  const VISIBILITY_FIELDS = ["Address Visibility", "Phone Visibility", "Email Visibility"];

  async function openPrivacyTab(page: import("@playwright/test").Page) {
    // The persisted query cache is written about a second after a save; drop it so a reload reads the server.
    if (page.url().startsWith("http")) {
      await page.evaluate(async () => {
        for (const db of await indexedDB.databases()) if (db.name) indexedDB.deleteDatabase(db.name);
      });
    }
    await page.goto("/mobile/profileEdit");
    const change = page.getByTestId("profile-edit-privacy");
    await change.waitFor({ state: "visible", timeout: 15000 });
    await change.click();
    await page.getByLabel("Email Visibility", { exact: true }).waitFor({ state: "visible", timeout: 15000 });
  }

  async function chooseLevel(page: import("@playwright/test").Page, label: string, option: string) {
    await page.getByLabel(label, { exact: true }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
    await page.locator('[role="listbox"]').waitFor({ state: "hidden", timeout: 5000 });
  }

  async function savePrivacy(page: import("@playwright/test").Page) {
    const saved = page.waitForResponse((r) => r.url().includes("/visibilityPreferences") && r.request().method() === "POST" && r.status() === 200, { timeout: 15000 });
    await page.getByRole("dialog").getByRole("button", { name: /^Save$/ }).click();
    await saved;
  }

  test("visibility dropdowns offer My Group Leaders and Staff and Staff Only", async ({ page }) => {
    await openPrivacyTab(page);
    for (const label of VISIBILITY_FIELDS) {
      await page.getByLabel(label, { exact: true }).click();
      const listbox = page.locator('[role="listbox"]');
      await expect(listbox.getByRole("option", { name: "My Groups Only", exact: true })).toBeVisible({ timeout: 10000 });
      await expect(listbox.getByRole("option", { name: "My Group Leaders and Staff", exact: true })).toBeVisible();
      await expect(listbox.getByRole("option", { name: "Staff Only", exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await listbox.waitFor({ state: "hidden", timeout: 5000 });
    }
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText(/Visible only to church staff and the leaders of groups you belong to/i);
    await expect(sheet).toContainText(/Visible only to church staff/i);
  });

  test("cancel restores directory participation and unsaved contact visibility", async ({ page }) => {
    await openPrivacyTab(page);
    const hidden = page.getByLabel("Hide me from the member directory");
    const email = page.getByLabel("Email Visibility", { exact: true });
    const saved = (await email.textContent())?.trim();
    const wasHidden = await hidden.isChecked();
    await hidden.click();
    await chooseLevel(page, "Email Visibility", saved === "Staff Only" ? "Members Only" : "Staff Only");
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
    await sheet.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(sheet).toBeHidden();
    await page.getByTestId("profile-edit-privacy").click();
    await expect(hidden).toBeChecked({ checked: wasHidden });
    await expect(email).toHaveText(saved || "");
    await expect(sheet.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  });

  test("choosing Staff Only for email saves and survives a reload", async ({ page }) => {
    await openPrivacyTab(page);
    // Start from the seed default even if an earlier run left a saved level behind.
    if ((await page.getByLabel("Email Visibility", { exact: true }).textContent())?.trim() !== "Members Only") {
      await chooseLevel(page, "Email Visibility", "Members Only");
      await savePrivacy(page);
      await openPrivacyTab(page);
    }
    await chooseLevel(page, "Email Visibility", "Staff Only");
    await savePrivacy(page);
    await openPrivacyTab(page);
    await expect(page.getByLabel("Email Visibility", { exact: true })).toHaveText("Staff Only", { timeout: 15000 });

    // Restore the seed default so directory specs keep seeing the demo user's email.
    await chooseLevel(page, "Email Visibility", "Members Only");
    await savePrivacy(page);
    await openPrivacyTab(page);
    await expect(page.getByLabel("Email Visibility", { exact: true })).toHaveText("Members Only", { timeout: 15000 });
  });
});

// ChurchAppsSupport#1448: members set their own title, and Add Family Member asks last name, title,
// mobile phone and household role. The demo church has no Directory Approval Group, so both save directly.
test.describe.serial("Mobile profile title and family member details", () => {
  const FAMILY_FIRST = "Zimrifamily";
  let api: ApiHandle;
  let demoPersonId = "";

  const findFamily = async (first = FAMILY_FIRST): Promise<PersonInterface[]> => {
    const response = await apiCall(api, "get", membershipUrl("/people/search?term=" + first));
    expect(response.ok()).toBeTruthy();
    return (await response.json()) || [];
  };

  const removeFamily = async (first = FAMILY_FIRST) => {
    for (const person of await findFamily(first)) await apiCall(api, "delete", membershipUrl("/people/" + person.id));
  };

  test.beforeAll(async () => {
    api = await getApi("demo", "MembershipApi");
    await removeFamily();
  });

  test.afterAll(async () => {
    await removeFamily();
    if (demoPersonId) {
      const me = await (await apiCall(api, "get", membershipUrl("/people/" + demoPersonId))).json();
      await apiCall(api, "post", membershipUrl("/people"), [{ ...me, name: { ...me.name, prefix: "" } }]);
    }
    await api.request.dispose();
  });

  test("Photo & name sheet saves a title", async ({ page }) => {
    await page.goto("/mobile/profileEdit");
    await page.getByTestId("profile-edit-name").click({ timeout: 30000 });
    const title = page.getByTestId("profile-title");
    await expect(title).toBeVisible({ timeout: 15000 });
    await title.fill("Dr");
    const saved = page.waitForRequest((r) => r.method() === "POST" && /\/membership\/people$/.test(r.url()), { timeout: 30000 });
    await page.getByRole("button", { name: "Save Changes" }).click();
    demoPersonId = (await saved).postDataJSON()[0].id;
    await expect(page.getByText("Your changes have been saved.")).toBeVisible({ timeout: 15000 });
    const me = await (await apiCall(api, "get", membershipUrl("/people/" + demoPersonId))).json();
    expect(me.name.prefix).toBe("Dr");
  });

  test("Add Family Member saves last name, title, phone and household role", async ({ page }) => {
    await page.goto("/mobile/profileEdit");
    await page.getByTestId("profile-edit-household").click({ timeout: 30000 });
    const sheet = page.getByRole("dialog");
    await sheet.getByTestId("family-member-first").fill(FAMILY_FIRST);
    await sheet.getByTestId("family-member-last").fill("Userson");
    await sheet.getByTestId("family-member-title").fill("Mr");
    await sheet.getByTestId("family-member-phone").fill("555-401-1448");
    await sheet.getByTestId("family-member-role").click();
    await page.getByRole("option", { name: "Child", exact: true }).click();
    await sheet.getByTestId("family-member-add").click();
    await expect(sheet).toContainText(`Mr ${FAMILY_FIRST} Userson`);

    const created = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/people/familyMember"), { timeout: 30000 });
    await sheet.getByRole("button", { name: "Save Changes" }).click();
    expect((await created).ok()).toBeTruthy();
    await expect(page.getByText("Your changes have been saved.")).toBeVisible({ timeout: 15000 });

    const [member] = await findFamily();
    expect(member).toBeTruthy();
    const full = await (await apiCall(api, "get", membershipUrl("/people/" + member.id))).json();
    expect(full.name).toMatchObject({ first: FAMILY_FIRST, last: "Userson", prefix: "Mr" });
    expect(full.householdRole).toBe("Child");
    expect(full.contactInfo.mobilePhone).toContain("555");
  });

  // ChurchAppsSupport#1554: a family member can be added with an email and a photo.
  test("Add Family Member saves an email and a photo", async ({ page }) => {
    const first = "Zimriphoto";
    await removeFamily(first);
    try {
      await page.goto("/mobile/profileEdit");
      await page.getByTestId("profile-edit-household").click({ timeout: 30000 });
      const sheet = page.getByRole("dialog");
      await sheet.getByTestId("family-member-first").fill(first);
      await sheet.getByTestId("family-member-email").fill("zimri.photo@example.com");
      await sheet.getByTestId("family-member-photo-input").setInputFiles(TEST_PHOTO);
      await expect(sheet.getByTestId("family-member-photo-preview")).toBeVisible({ timeout: 15000 });
      await sheet.getByTestId("family-member-add").click();
      await expect(sheet).toContainText("zimri.photo@example.com");

      const created = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/people/familyMember"), { timeout: 30000 });
      await sheet.getByRole("button", { name: "Save Changes" }).click();
      expect((await created).ok()).toBeTruthy();
      await expect(page.getByText("Your changes have been saved.")).toBeVisible({ timeout: 15000 });

      const [member] = await findFamily(first);
      expect(member).toBeTruthy();
      const full = await (await apiCall(api, "get", membershipUrl("/people/" + member.id))).json();
      expect(full.contactInfo.email).toBe("zimri.photo@example.com");
      expect(full.photo).toContain("/membership/people/" + member.id + ".png?dt=");
    } finally {
      await removeFamily(first);
    }
  });
});

// ChurchAppsSupport#1481: the Title suggestions come from the church's own title list.
test.describe.serial("Mobile profile church title list", () => {
  let api: ApiHandle;
  let original: GenericSettingInterface | undefined;

  const titleOptions = async () => {
    const response = await apiCall(api, "get", membershipUrl("/settings"));
    expect(response.ok()).toBeTruthy();
    const settings: GenericSettingInterface[] = await response.json();
    return settings.find((setting) => setting.keyName === "titleOptions");
  };

  test.beforeAll(async () => {
    api = await getApi("demo", "MembershipApi");
    original = await titleOptions();
    const res = await apiCall(api, "post", membershipUrl("/settings"), [{ ...(original || { churchId: DEMO_CHURCH.ID, keyName: "titleOptions", public: 1 }), value: JSON.stringify(["Deacon", "Elder"]) }]);
    expect(res.ok()).toBeTruthy();
  });

  test.afterAll(async () => {
    const current = await titleOptions();
    if (current) await apiCall(api, "post", membershipUrl("/settings"), [{ ...current, value: original?.value ?? "[]" }]);
    await api.request.dispose();
  });

  test("Photo & name sheet suggests the church's titles", async ({ page }) => {
    await page.goto("/mobile/profileEdit");
    await page.getByTestId("profile-edit-name").click({ timeout: 30000 });
    const title = page.getByTestId("profile-title");
    await expect(title).toBeVisible({ timeout: 15000 });
    await title.click();
    await expect(page.getByRole("option", { name: "Deacon", exact: true })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("option", { name: "Elder", exact: true })).toBeVisible();
    await expect(page.getByRole("option", { name: "Pastor", exact: true })).toHaveCount(0);
  });
});

// A member can add their anniversary beside their birth date; it saves the same way.
test.describe.serial("Mobile profile anniversary", () => {
  let api: ApiHandle;
  let demoPersonId = "";

  test.beforeAll(async () => {
    api = await getApi("demo", "MembershipApi");
  });

  test.afterAll(async () => {
    if (demoPersonId) {
      const me = await (await apiCall(api, "get", membershipUrl("/people/" + demoPersonId))).json();
      // The demo seed has no anniversary.
      await apiCall(api, "post", membershipUrl("/people"), [{ ...me, anniversary: null }]);
    }
    await api.request.dispose();
  });

  test("Contact sheet saves an anniversary and the Contact section shows it", async ({ page }) => {
    await page.goto("/mobile/profileEdit");
    await page.getByTestId("profile-edit-contact").click({ timeout: 30000 });
    const anniversary = page.getByLabel("Anniversary", { exact: true });
    await expect(anniversary).toBeVisible({ timeout: 15000 });
    await expect(page.getByLabel("Birth Date", { exact: true })).toBeVisible();
    await anniversary.fill("2011-06-18");

    const saved = page.waitForRequest((r) => r.method() === "POST" && /\/membership\/people$/.test(r.url()), { timeout: 30000 });
    await page.getByRole("button", { name: "Save Changes" }).click();
    const body = (await saved).postDataJSON()[0];
    demoPersonId = body.id;
    await expect(page.getByText("Your changes have been saved.")).toBeVisible({ timeout: 15000 });

    const me = await (await apiCall(api, "get", membershipUrl("/people/" + demoPersonId))).json();
    expect(String(me.anniversary).slice(0, 10)).toBe("2011-06-18");

    await page.waitForTimeout(1500);
    await page.goto("/mobile/profileEdit");
    await expect(page.locator("main")).toContainText("Anniversary", { timeout: 30000 });
  });
});
