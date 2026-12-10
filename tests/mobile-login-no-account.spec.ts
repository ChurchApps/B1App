import { test, expect, type Page } from "@playwright/test";

// The Api answers "emailed" for every address on /users/requestLoginCode and /users/forgot so it cannot be
// used to probe for accounts, and sends nothing when there is no account. The mobile sign-in must not then
// tell the member a code is on its way: it should say there is no account and offer to create one, the same
// as a wrong password does. The local stack sends no mail, so the two send endpoints get production's uniform
// answer here; /users/checkEmail is the real Api on demo data.
const NO_ACCOUNT_EMAIL = "no-such-member@example.com";

const cors = { "Access-Control-Allow-Origin": "*" };

const submitFor = async (page: Page, linkText: string, sendCalls: string[]) => {
  await page.route(/\/membership\/users\/(requestLoginCode|forgot)$/, (route) => {
    if (route.request().method() !== "POST") return route.continue();
    sendCalls.push(route.request().url());
    return route.fulfill({ status: 200, headers: cors, json: { emailed: true } });
  });
  await page.goto("/mobile/login");
  await page.getByText(linkText).click();
  await page.locator('input[type="email"]').first().fill(NO_ACCOUNT_EMAIL);
  await page.getByRole("button", { name: "Send code" }).click();
};

test.describe("Mobile sign-in for an email with no account", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const linkText of ["Email me a code", "Forgot password?"]) {
    test(`"${linkText}" offers to create an account instead of asking for a code`, async ({ page }) => {
      const sendCalls: string[] = [];
      await submitFor(page, linkText, sendCalls);
      await expect(page.getByText("We couldn't find an account with that email. Want to create one?")).toBeVisible({ timeout: 20000 });
      await expect(page.getByRole("button", { name: "Register" })).toBeVisible();
      await expect(page.locator('input[inputmode="numeric"]')).toHaveCount(0);
      expect(sendCalls).toEqual([]);
    });
  }
});
