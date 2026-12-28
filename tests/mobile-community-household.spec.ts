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

test("Households lists a family's children in the Api's order, oldest first, not by name", async ({ page }) => {
  const member = (id: string, first: string, householdRole: string, householdOrder: number) =>
    ({ id, name: { display: `${first} Smith`, first, last: "Smith" }, householdId: "HOU1", householdRole, householdOrder, membershipStatus: "Member", contactInfo: {} });
  const family = [member("anna", "Anna", "Child", 4), member("caleb", "Caleb", "Child", 3), member("john", "John", "Head", 0), member("luke", "Luke", "Child", 2), member("mary", "Mary", "Spouse", 1)];
  await page.route("**/membership/people", (route) => route.fulfill({ json: family }));

  await page.goto("/mobile/community?list=households");
  const main = page.locator("main");
  await expect(main.getByText("Smith, John & Mary")).toBeVisible({ timeout: 30000 });
  await expect(main.getByText("Luke, Caleb, Anna", { exact: true })).toBeVisible();

  await main.getByText("Smith, John & Mary").click();
  const rows = main.getByTestId(/^household-member-/);
  await expect(rows).toHaveText([/John Smith/, /Mary Smith/, /Luke Smith/, /Caleb Smith/, /Anna Smith/]);
});
