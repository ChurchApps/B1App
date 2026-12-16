import { test, expect, type Page } from "@playwright/test";

// Shared mutable Stripe test customer; serial to prevent card-wipe races between blocks.
test.describe.configure({ mode: "serial" });

const CARD_OK = "4242424242424242";
const CARD_OK2 = "5555555555554444";
const CARD_DECLINE = "4000000000000002";
const STRIPE_CARD_FRAME = 'iframe[title="Secure card payment input frame"]';

async function fillStripeCard(page: Page, number: string, exp = "1234", cvc = "123", postal = "42424") {
  const frame = page.frameLocator(STRIPE_CARD_FRAME);
  await frame.locator('[name="cardnumber"]').waitFor({ state: "visible", timeout: 20000 });
  await frame.locator('[name="cardnumber"]').fill(number);
  await frame.locator('[name="exp-date"]').fill(exp);
  await frame.locator('[name="cvc"]').fill(cvc);
  const postalField = frame.locator('[name="postal"]');
  if (await postalField.count()) await postalField.fill(postal);
}

function captureDiagnostics(page: Page) {
  const log: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !/IDBObjectStore|status of 429|Hydration/.test(m.text())) {
      log.push(`[console.error] ${m.text().slice(0, 500)}`);
    }
  });
  page.on("pageerror", (e) => {
    if (/IDBObjectStore|Hydration/.test(e.message)) return;
    log.push(`[pageerror] ${e.message.slice(0, 500)}`);
  });
  page.on("response", async (r) => {
    const u = r.url();
    if (/\/donate\/(charge|subscribe)|\/paymentmethods/.test(u)) {
      let body = "";
      try { body = JSON.stringify(await r.json()); } catch { /* non-json */ }
      log.push(`[${r.request().method()} ${r.status()}] ${u.replace(/^https?:\/\/[^/]+/, "")} -> ${body.slice(0, 300)}`);
    }
  });
  return log;
}

async function openGiveSlice(page: Page) {
  await page.goto("/mobile/donate?view=give");
  await page.locator("#single-donation-button").waitFor({ state: "visible", timeout: 20000 });
}

async function openManageSlice(page: Page) {
  await page.goto("/mobile/donate?view=manage");
  await page.getByRole("heading", { name: "Payment Methods", exact: true }).waitFor({ state: "visible", timeout: 20000 });
}

async function fillDonationDetails(page: Page, amount: string, card: string) {
  await page.locator("#donation-details").waitFor({ state: "visible", timeout: 15000 });
  await page.locator('input[name="amount"]').first().fill(amount);
  // Stripe iframe loads async; bare count() races it.
  const frame = page.locator(STRIPE_CARD_FRAME);
  const select = page.locator("#payment-method-select");
  await expect(frame.or(select).first()).toBeVisible({ timeout: 20000 });
  if (await frame.count()) await fillStripeCard(page, card);
}

async function submitDonation(page: Page) {
  await page.locator('button[aria-label="save-button"]').click(); // Preview
  const donateBtn = page.locator('button[aria-label="donate-button"]');
  await donateBtn.waitFor({ state: "visible", timeout: 10000 });
  await donateBtn.click();
}

// Menu can remount and dismiss on gateway refetch; retry until CardForm iframe appears.
async function addCardViaManage(page: Page, card: string) {
  await openManageSlice(page);
  await expect(async () => {
    await page.getByLabel("add-button").click();
    await page.getByLabel("add-card").click({ timeout: 2000 });
    await expect(page.locator(STRIPE_CARD_FRAME)).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 30000 });
  await fillStripeCard(page, card);
  await page.locator('button[aria-label="save-button"]').click();
}

async function deleteAllCards(page: Page) {
  page.on("dialog", (d) => d.accept());
  await openManageSlice(page);
  // Component invalidates + refetches after each delete; re-nav would restore stale cache.
  for (let i = 0; i < 8; i++) {
    const count = await page.getByLabel("edit-button").count();
    if (count === 0) break;
    await page.getByLabel("edit-button").first().click();
    await page.locator('button[aria-label="delete-button"], button:has-text("Delete")').first().click();
    await expect(page.getByLabel("edit-button")).toHaveCount(count - 1, { timeout: 20000 });
  }
}

test.describe.serial("Stripe member donations (real test-mode charges)", () => {
  test("one-time donation with a new card (inline entry)", async ({ page }) => {
    const diag = captureDiagnostics(page);
    await deleteAllCards(page); // deterministic clean slate -> inline card entry
    await openGiveSlice(page);
    await fillDonationDetails(page, "5", CARD_OK);
    await submitDonation(page);

    let ok = true;
    await expect(page.getByText(/Thank you for your donation/i)).toBeVisible({ timeout: 45000 }).catch(() => { ok = false; });
    if (!ok) console.log("DIAG:\n" + diag.join("\n"));
    expect(ok, "No success Alert after one-time donation").toBe(true);
  });

  test("saved card appears on Manage slice", async ({ page }) => {
    await openManageSlice(page);
    await expect(page.getByText(/\*{2,4}4242/).first()).toBeVisible({ timeout: 20000 });
  });

  test("add a second card via Manage slice (CardForm)", async ({ page }) => {
    const diag = captureDiagnostics(page);
    await addCardViaManage(page, CARD_OK2);

    let ok = true;
    await expect(page.getByText(/added|saved/i).first()).toBeVisible({ timeout: 30000 }).catch(() => { ok = false; });
    if (!ok) console.log("DIAG:\n" + diag.join("\n"));
    await expect(page.getByText(/\*{2,4}4444/).first()).toBeVisible({ timeout: 30000 });
  });

  test("recurring donation with a saved card", async ({ page }) => {
    const diag = captureDiagnostics(page);
    await openGiveSlice(page);
    await page.locator("#recurring-donation-button").click();
    await page.locator("#frequency-select").waitFor({ state: "visible", timeout: 15000 });
    await fillDonationDetails(page, "10", CARD_OK);
    await submitDonation(page);

    let ok = true;
    await expect(page.getByText(/Recurring donation created|Thank you for your donation/i)).toBeVisible({ timeout: 45000 }).catch(() => { ok = false; });
    if (!ok) console.log("DIAG:\n" + diag.join("\n"));
    expect(ok, "No success Alert after recurring donation").toBe(true);
  });

  // #1120: on an iPhone-portrait viewport the recurring-donation edit pencil sits in the
  // last column of a 5-column table and was clipped by DisplayBox's overflowX:hidden.
  // Note: overflow:hidden still honours a programmatic scrollLeft, so the gesture below is a
  // real wheel event -- that is the only thing a phone user actually has.
  test("recurring donation edit pencil is reachable at phone width", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // RecurringDonations renders only after the subscriptions query resolves.
    await page.goto("/mobile/donate?view=manage");

    const recurringBox = page.locator('[data-testid="recurring-donations"]');
    await expect(recurringBox).toBeVisible({ timeout: 20000 });
    const editBtn = recurringBox.locator('button[aria-label="edit-button"]').first();
    await expect(editBtn).toBeVisible({ timeout: 20000 });

    const scrollPort = recurringBox.locator("#display-box-content");
    const port = await scrollPort.evaluate((el) => ({
      clientWidth: (el as HTMLElement).clientWidth,
      scrollWidth: (el as HTMLElement).scrollWidth
    }));

    // The table must be confined to a scrollport inside the phone, not widen the page.
    expect(port.clientWidth, "scrollport is wider than the phone").toBeLessThanOrEqual(390);
    expect(await page.evaluate(() => document.documentElement.scrollWidth),
      "the table widened the whole page instead of scrolling").toBeLessThanOrEqual(390);

    if (port.scrollWidth > port.clientWidth) {
      await scrollPort.hover();
      await page.mouse.wheel(port.scrollWidth, 0);
      await expect
        .poll(() => scrollPort.evaluate((el) => (el as HTMLElement).scrollLeft),
          { message: "the overflowing table does not scroll for a phone user", timeout: 5000 })
        .toBeGreaterThan(0);
    }

    const metrics = await editBtn.evaluate((btn) => {
      const r = btn.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        left: r.left,
        right: r.right,
        width: r.width,
        innerWidth: window.innerWidth,
        hitIsButton: !!hit && (hit === btn || btn.contains(hit))
      };
    });
    expect(metrics.width).toBeGreaterThan(0);
    expect(metrics.left, "edit pencil is off the left edge").toBeGreaterThanOrEqual(0);
    expect(metrics.right, "edit pencil is off the right edge").toBeLessThanOrEqual(metrics.innerWidth);
    expect(metrics.hitIsButton, "edit pencil is covered by a clipping ancestor").toBe(true);
  });

  test("pause and resume the recurring donation, then cancel it (RecurringDonations)", async ({ page }) => {
    const diag = captureDiagnostics(page);
    page.on("dialog", (d) => d.accept()); // window.confirm on pause + cancel

    // RecurringDonations renders only after the subscriptions query resolves.
    await page.goto("/mobile/donate?view=manage");
    const recurringBox = page.locator('[data-testid="recurring-donations"]');
    await expect(recurringBox).toBeVisible({ timeout: 20000 });
    const pauseBtn = recurringBox.locator('button[aria-label="pause-subscription"]').first();
    await expect(pauseBtn).toBeVisible({ timeout: 20000 });

    const pausePost = page.waitForResponse((r) => /\/subscriptions\/.+\/pause/.test(r.url()) && r.request().method() === "POST", { timeout: 15000 });
    await pauseBtn.click();
    const pauseResp = await pausePost;
    if (!pauseResp.ok()) console.log("DIAG:\n" + diag.join("\n"));
    expect(pauseResp.ok(), "pause response ok").toBe(true);

    await expect(recurringBox.getByText("Paused", { exact: true })).toBeVisible({ timeout: 15000 });
    const resumeBtn = recurringBox.locator('button[aria-label="resume-subscription"]').first();
    await expect(resumeBtn).toBeVisible({ timeout: 10000 });

    const resumePost = page.waitForResponse((r) => /\/subscriptions\/.+\/resume/.test(r.url()) && r.request().method() === "POST", { timeout: 15000 });
    await resumeBtn.click();
    const resumeResp = await resumePost;
    expect(resumeResp.ok(), "resume response ok").toBe(true);

    await expect(recurringBox.getByText("Paused", { exact: true })).toHaveCount(0, { timeout: 15000 });
    await expect(recurringBox.locator('button[aria-label="pause-subscription"]').first()).toBeVisible({ timeout: 15000 });

    // Cleanup: cancel so this recurring donation doesn't linger for the next run.
    const cancelDelete = page.waitForResponse((r) => /\/subscriptions\//.test(r.url()) && r.request().method() === "DELETE", { timeout: 15000 });
    await recurringBox.locator('button[aria-label="cancel-subscription"]').first().click();
    const cancelResp = await cancelDelete;
    expect(cancelResp.ok(), "cancel response ok").toBe(true);
  });

  test("delete a card via Manage slice", async ({ page }) => {
    const diag = captureDiagnostics(page);
    await openManageSlice(page);
    const before = await page.getByLabel("edit-button").count();
    expect(before, "expected at least one saved card to delete").toBeGreaterThan(0);

    page.on("dialog", (d) => d.accept());
    await page.getByLabel("edit-button").first().click();
    await page.locator('button[aria-label="delete-button"], button:has-text("Delete")').first().click();

    await expect(page.getByLabel("edit-button"), "card count should drop by one after delete")
      .toHaveCount(before - 1, { timeout: 30000 }).catch(() => { console.log("DIAG:\n" + diag.join("\n")); throw new Error("delete did not reduce card count"); });
  });
});

test.describe("Stripe guest (unauthenticated) donation", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("a guest can donate with the test card", async ({ page }) => {
    const diag = captureDiagnostics(page);
    const gatewayResponse = page.waitForResponse((res) => res.url().includes("/giving/donate/gateways/"));
    await page.goto("/mobile/donate");
    const { gateways } = await (await gatewayResponse).json();
    test.skip(gateways?.length !== 1 || gateways[0].provider !== "Stripe" || !gateways[0].publicKey?.startsWith("pk_test_"), "Requires the demo Stripe test gateway");
    await page.locator('input[name="firstName"]').waitFor({ state: "visible", timeout: 30000 });
    await page.locator('input[name="firstName"]').fill("Guest");
    await page.locator('input[name="lastName"]').fill("Donor");
    await page.locator('input[name="email"]').fill(`guest+${Date.now()}@example.com`);
    await page.locator('input[name="amount"]').first().fill("5");

    await page.frameLocator('iframe[title="Secure card number input frame"]').locator('[name="cardnumber"]').fill(CARD_OK);
    await page.frameLocator('iframe[title="Secure expiration date input frame"]').locator('[name="exp-date"]').fill("1234");
    await page.frameLocator('iframe[title="Secure CVC input frame"]').locator('[name="cvc"]').fill("123");

    // The three hosted fields report completion asynchronously to the parent page.
    await expect(page.locator(".StripeElement--complete")).toHaveCount(3);
    const donate = page.getByRole("button", { name: "Donate", exact: true });
    await donate.focus();
    const charge = page.waitForResponse((res) => res.url().includes("/giving/donate/charge") && res.request().method() === "POST", { timeout: 45000 });
    await donate.press("Enter");
    expect((await charge).ok()).toBeTruthy();

    let ok = true;
    await expect(page.getByText(/thank you/i).first()).toBeVisible({ timeout: 45000 }).catch(() => { ok = false; });
    if (!ok) console.log("DIAG:\n" + diag.join("\n"));
    expect(ok, "guest donation produced no thank-you confirmation").toBe(true);
  });

  test("choosing to give anonymously drops the name fields and the recurring option", async ({ page }) => {
    await page.goto("/mobile/donate");
    await page.locator('input[name="firstName"]').waitFor({ state: "visible", timeout: 30000 });
    await expect(page.locator('button[aria-label="recurring-donation"]')).toBeVisible();

    await page.getByLabel("anonymous").check();

    await expect(page.locator('input[name="firstName"]')).toHaveCount(0);
    await expect(page.locator('input[name="lastName"]')).toHaveCount(0);
    await expect(page.locator('button[aria-label="recurring-donation"]')).toHaveCount(0);
    await expect(page.locator('input[name="email"]')).toBeVisible();
  });
});

test.describe.serial("Stripe donation error handling", () => {
  // Stale card state can surface different errors; one retry from clean state clears it.
  test.describe.configure({ retries: 1 });

  test("a declined card surfaces an error (no stuck spinner)", async ({ page }) => {
    const diag = captureDiagnostics(page);
    await deleteAllCards(page); // clean slate -> inline entry shows the decline card

    // In-page slice switch (not re-nav) keeps live 0-card state for inline card entry.
    await page.getByRole("link", { name: /Back to Giving/i }).click();
    await page.locator("main").getByRole("button", { name: /^Give$/ }).click();
    await page.locator("#single-donation-button").waitFor({ state: "visible", timeout: 15000 });
    await fillDonationDetails(page, "5", CARD_DECLINE);
    await submitDonation(page);

    const errAlert = page.getByRole("alert").filter({ hasText: /declin|payment|card|error|fail|cannot|could not/i }).first();
    let errored = true;
    await expect(errAlert).toBeVisible({ timeout: 45000 }).catch(() => { errored = false; });
    console.log("DIAG:\n" + diag.join("\n"));
    expect(errored, "failed charge produced no visible error (stuck spinner / silent failure)").toBe(true);
    await expect(errAlert).not.toContainText("{"); // no raw JSON leaking to donors

    await expect(page.locator('button[aria-label="donate-button"]')).toHaveCount(0, { timeout: 10000 });
    await expect(page.locator('button[aria-label="save-button"]')).toBeEnabled({ timeout: 10000 });
  });

  test("a fixed error does not re-appear when re-previewing", async ({ page }) => {
    await deleteAllCards(page); // clean slate -> inline card entry
    await page.getByRole("link", { name: /Back to Giving/i }).click();
    await page.locator("main").getByRole("button", { name: /^Give$/ }).click();
    await page.locator("#single-donation-button").waitFor({ state: "visible", timeout: 15000 });
    await page.locator("#donation-details").waitFor({ state: "visible", timeout: 15000 });
    await page.locator('input[name="amount"]').first().fill("5");

    const frame = page.frameLocator(STRIPE_CARD_FRAME);
    await frame.locator('[name="cardnumber"]').waitFor({ state: "visible", timeout: 20000 });
    await frame.locator('[name="cardnumber"]').fill(CARD_OK);
    await frame.locator('[name="exp-date"]').fill("1234");
    await frame.locator('[name="cvc"]').fill("123");

    await page.locator('button[aria-label="save-button"]').click(); // Preview
    await page.locator('button[aria-label="donate-button"]').click(); // Donate -> error toast
    const toast = page.getByText(/postal code is incomplete/i);
    await expect(toast).toBeVisible({ timeout: 20000 });

    await expect(toast).toBeHidden({ timeout: 12000 });

    // Open modal makes Playwright treat toast as aria-hidden; check offset visibility.
    await frame.locator('[name="postal"]').fill("42424");
    await page.locator('button[aria-label="save-button"]').click(); // Preview again
    await page.waitForTimeout(900);
    const staleToastShown = await page.evaluate(() => {
      const isShown = (el: Element) => !!((el as HTMLElement).offsetWidth || (el as HTMLElement).offsetHeight || el.getClientRects().length);
      return Array.from(document.querySelectorAll('[role="alert"]')).some(
        (el) => /your postal code is incomplete/i.test(el.textContent || "") && isShown(el)
      );
    });
    expect(staleToastShown, "stale error toast re-appeared after re-preview").toBe(false);
  });
});
