import { test, expect, type Page } from "@playwright/test";

// A member's profile hid its household section and always offered Message, because the Api only gives a plain member
// the directory fields. Mocked, so it holds whatever the demo directory settings are.
const TARGET = { id: "PER00000056", name: { display: "Christopher Thomas" }, membershipStatus: "Member", contactInfo: { email: "c@example.com" } };

const mockProfile = async (page: Page, person: object, household: unknown, status = 200) => {
  await page.route("**/membership/people/PER00000056", (route) => route.fulfill({ json: person }));
  await page.route("**/membership/people/PER00000056/household", (route) => route.fulfill({ status, json: household }));
  await page.goto("/mobile/community/PER00000056");
  await expect(page.getByRole("heading", { name: "Christopher Thomas" })).toBeVisible({ timeout: 30000 });
};

test("lists the household the Api returns for a directory profile", async ({ page }) => {
  await mockProfile(page, TARGET, [{ id: "PER00000056", name: { display: "Christopher Thomas" } }, { id: "PER00000057", name: { display: "Angela Thomas" }, householdRole: "Spouse" }]);
  await expect(page.getByText("Household Members")).toBeVisible();
  await expect(page.getByRole("link", { name: /Angela Thomas/ })).toHaveAttribute("href", /\/mobile\/community\/PER00000057$/);
  await expect(page.getByRole("button", { name: /send message/i })).toBeVisible();
});

test("offers no Message button to someone who turned messages off", async ({ page }) => {
  await mockProfile(page, { ...TARGET, allowDirectMessages: false }, []);
  await expect(page.getByText("c@example.com")).toBeVisible();
  await expect(page.getByRole("button", { name: /send message/i })).toHaveCount(0);
});

test("a server without the household lookup just leaves the section out", async ({ page }) => {
  await mockProfile(page, TARGET, {}, 404);
  await expect(page.getByText("c@example.com")).toBeVisible();
  await expect(page.getByText("Household Members")).toHaveCount(0);
});
