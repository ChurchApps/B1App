import { test, expect, type Page } from "@playwright/test";

// The demo churches have no PawaPay account, so the gateway and the mobile money endpoints are stubbed.
// The Api side is covered by DonateController.mobileMoney.test.ts in the Api repo.
const GATEWAY = { id: "GAT-PAWAPAY-TEST", provider: "PawaPay", publicKey: "", payFees: false, currency: "zmw", environment: "sandbox", enabled: true };
const network = (code: string, name: string, more = {}) => ({
  code,
  name,
  country: "ZMB",
  countryName: "Zambia",
  prefix: "260",
  authType: "PROVIDER_AUTH",
  decimals: 2,
  min: 1,
  max: 50000,
  available: true,
  instructions: { en: ["Enter your PIN on your phone"] },
  ...more
});
const NETWORKS = [network("MTN_MOMO_ZMB", "MTN"), network("AIRTEL_OAPI_ZMB", "Airtel", { decimals: 0 }), network("ZAMTEL_ZMB", "Zamtel", { available: false })];

// Answers the status checks one after another, then keeps repeating the last.
async function stubPawaPay(page: Page, statuses: object[]) {
  const sent: { starts: Record<string, unknown>[]; charges: Record<string, unknown>[] } = { starts: [], charges: [] };
  await page.route("**/giving/gateways", (route) => route.fulfill({ json: [GATEWAY] }));
  await page.route("**/giving/donate/gateways/**", (route) => route.fulfill({ json: { gateways: [GATEWAY] } }));
  await page.route("**/giving/donate/fee*", (route) => route.fulfill({ json: { calculatedFee: 0 } }));
  await page.route("**/giving/donate/mobile-money/networks/**", (route) => route.fulfill({ json: { networks: NETWORKS } }));
  await page.route("**/giving/donate/mobile-money/start", (route) => {
    sent.starts.push(route.request().postDataJSON());
    return route.fulfill({ json: { status: "pending" } });
  });
  await page.route("**/giving/donate/mobile-money/status/**", (route) => route.fulfill({ json: statuses.length > 1 ? statuses.shift() : statuses[0] }));
  await page.route("**/giving/donate/charge", (route) => {
    sent.charges.push(route.request().postDataJSON());
    return route.fulfill({ json: { id: sent.charges[0].id, status: "succeeded", provider: "pawapay" } });
  });
  return sent;
}

async function fillGift(page: Page, amount: string) {
  await page.getByTestId("mobile-network-select").click();
  await page.getByTestId("mobile-network-MTN_MOMO_ZMB").click();
  await page.getByLabel(/Mobile money phone number/i).fill("0763456789");
  await page.locator('input[name="amount"]').first().fill(amount);
}

test.describe("PawaPay mobile money on the member form", () => {
  async function openGiveSlice(page: Page) {
    await page.goto("/mobile/donate?view=give");
    await page.getByTestId("mobile-money-entry").waitFor({ state: "visible", timeout: 30000 });
  }

  async function submit(page: Page) {
    await page.locator('button[aria-label="save-button"]').click();
    await page.locator('button[aria-label="donate-button"]').click();
  }

  test("the donor approves on the phone and the gift is charged with that payment", async ({ page }) => {
    const sent = await stubPawaPay(page, [{ status: "pending" }, { status: "pending" }, { status: "complete" }]);
    await openGiveSlice(page);
    await expect(page.locator("#recurring-donation-button")).toHaveCount(0);
    await fillGift(page, "25");
    await submit(page);
    await expect(page.getByTestId("mobile-money-waiting")).toContainText("Enter your PIN on your phone");
    await expect(page.getByText(/Thank you for your donation/i)).toBeVisible({ timeout: 30000 });
    expect(sent.starts).toHaveLength(1);
    expect(sent.starts[0]).toMatchObject({ purpose: "gift", amount: 25, network: "MTN_MOMO_ZMB", phone: "0763456789" });
    expect(sent.charges).toHaveLength(1);
    expect(sent.charges[0]).toMatchObject({ provider: "pawapay", id: sent.starts[0].id, amount: 25 });
  });

  test("a declined prompt shows the reason and charges nothing", async ({ page }) => {
    const sent = await stubPawaPay(page, [{ status: "failed", error: "There is not enough money in this mobile money account." }]);
    await openGiveSlice(page);
    await fillGift(page, "26");
    await submit(page);
    await expect(page.getByText(/not enough money/i)).toBeVisible({ timeout: 20000 });
    expect(sent.charges).toHaveLength(0);
  });

  test("giving again after stopping finishes the first payment instead of asking twice", async ({ page }) => {
    const statuses: object[] = [{ status: "pending" }];
    const sent = await stubPawaPay(page, statuses);
    await openGiveSlice(page);
    await fillGift(page, "27");
    await submit(page);
    await page.getByTestId("mobile-money-stop").click();
    await expect(page.getByText(/not finished yet/i)).toBeVisible({ timeout: 15000 });
    statuses[0] = { status: "complete" };
    await submit(page);
    await expect(page.getByText(/Thank you for your donation/i)).toBeVisible({ timeout: 30000 });
    expect(sent.starts).toHaveLength(1);
    expect(sent.charges[0].id).toBe(sent.starts[0].id);
  });

  test("a network that is down cannot be chosen", async ({ page }) => {
    await stubPawaPay(page, [{ status: "pending" }]);
    await openGiveSlice(page);
    await page.getByTestId("mobile-network-select").click();
    await expect(page.getByTestId("mobile-network-ZAMTEL_ZMB")).toHaveAttribute("aria-disabled", "true");
  });
});

test.describe("PawaPay mobile money on the guest form", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("an anonymous guest can give", async ({ page }) => {
    const sent = await stubPawaPay(page, [{ status: "complete", pass: "fresh-pass" }]);
    await page.goto("/mobile/donate");
    await page.getByTestId("mobile-money-entry").waitFor({ state: "visible", timeout: 30000 });
    await page.getByRole("checkbox", { name: "anonymous" }).check();
    await page.locator('input[name="email"]').fill("guest@example.com");
    await fillGift(page, "28");
    await page.getByRole("button", { name: "Donate", exact: true }).last().click();
    await expect(page.getByText(/Thank you for your donation/i)).toBeVisible({ timeout: 30000 });
    expect(sent.charges[0]).toMatchObject({ provider: "pawapay", id: sent.starts[0].id, amount: 28, anonymous: true, captchaPass: "fresh-pass" });
  });
});
