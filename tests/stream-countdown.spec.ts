import { test, expect } from "@playwright/test";
import { membershipUrl } from "./helpers/api";
import { DEMO_CHURCH } from "./helpers/fixtures";

test("a viewer who arrives before the service sees the video start without reloading", async ({ page }) => {
  const appearance = await page.request.get(membershipUrl("/settings/public/" + DEMO_CHURCH.ID));
  expect(appearance.ok()).toBe(true);
  const { logoDark } = await appearance.json();
  const lookups: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/membership/churches/lookup/") lookups.push(request.url());
  });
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
  const logo = logoDark && logoDark !== "null" ? `url("${logoDark}")` : "";
  expect(await container.locator("#noVideoContent").evaluate(element => element.style.backgroundImage)).toBe(logo);
  await expect(container.locator("#videoFrame")).toHaveCount(0);
  await expect(container.locator("#videoFrame")).toHaveCount(1, { timeout: 30000 });
  expect(lookups).toEqual([]);
});

test("a saved Prayer tab is not shown, since it has nothing to open", async ({ page }) => {
  await page.route("**/preview/data/**", async (route) => {
    const res = await route.fetch();
    const data = await res.json();
    // With no service coming up, the signed-in demo host gets no Host Chat tab.
    data.services = [];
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

test("mobile stream keeps a viewer's chosen name when sending and reopening chat", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(/youtube\.com|vimeo\.com/, route => route.fulfill({ contentType: "text/html", body: "" }));
  await page.route("**/preview/data/**", async route => {
    const response = await route.fetch();
    const data = await response.json();
    data.tabs = [{ type: "chat", text: "Service chat", icon: "chat", url: "", data: "" }];
    await route.fulfill({ response, json: data });
  });

  await page.goto("/mobile/stream");
  const open = page.getByRole("region", { name: "Service chat" }).getByText("Open chat", { exact: true });
  await open.click({ timeout: 30000 });
  await expect(page.locator("#chatSend")).toBeVisible();
  const name = page.getByTestId("chat-display-name");
  await expect(name).toHaveText("Demo User", { timeout: 30000 });
  await page.getByRole("button", { name: "Update Name" }).click();
  await page.getByTestId("embedded-chat-name-input").getByRole("textbox").fill("  Casey Van Lee  ");
  await page.getByTestId("chat-name-update-button").click();
  await expect(name).toHaveText("Casey Van Lee");

  const message = `mobile-stream-${Date.now()}`;
  await page.locator("#sendChatText").fill(message);
  const request = page.waitForRequest(req => req.method() === "POST" && /\/messaging\/messages(\/send)?$/.test(req.url()));
  await page.getByTestId("send-message-button").click();
  expect((await request).postDataJSON()[0]).toMatchObject({ content: message, displayName: "Casey Van Lee" });
  await expect(page.locator("#chatReceive")).toContainText(message);

  await page.getByRole("button", { name: /Back to Stream/ }).click();
  await open.click();
  await expect(name).toHaveText("Casey Van Lee");
});
