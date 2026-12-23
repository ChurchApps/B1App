import { test, expect } from "@playwright/test";

test("a viewer who arrives before the service sees the video start without reloading", async ({ page }) => {
  const serviceTime = new Date(Date.now() + 15000).toISOString();
  await page.route(/youtube\.com|vimeo\.com/, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<html></html>" }));
  await page.route("**/preview/data/**", async (route) => {
    const res = await route.fetch();
    const data = await res.json();
    const first = data.services[0];
    data.services = [{ ...first, serviceTime, earlyStart: "0:00", chatBefore: "60:00", chatAfter: "60:00" }];
    await route.fulfill({ response: res, json: data });
  });

  await page.goto("/stream");
  const container = page.locator("#videoContainer");
  await expect(container.locator("#noVideoContent p")).toHaveText(/^00:00:\d\d$/, { timeout: 30000 });
  await expect(container.locator("#videoFrame")).toHaveCount(0);
  await expect(container.locator("#videoFrame")).toHaveCount(1, { timeout: 30000 });
});

test("a saved Prayer tab is not shown, since it has nothing to open", async ({ page }) => {
  await page.route("**/preview/data/**", async (route) => {
    const res = await route.fetch();
    const data = await res.json();
    data.tabs = [
      { type: "prayer", text: "Prayer", icon: "favorite", url: "", data: "" },
      { type: "url", text: "Notes", icon: "link", url: "https://example.com/notes", data: "" }
    ];
    await route.fulfill({ response: res, json: data });
  });
  await page.route("https://example.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<html></html>" }));

  await page.goto("/stream");
  const tabs = page.locator("#interactionContainer a.streamingTab");
  await expect(tabs).toHaveCount(1, { timeout: 30000 });
  await expect(tabs).toContainText("Notes");
  await expect(page.locator("#interactionContainer iframe")).toBeVisible();
});
