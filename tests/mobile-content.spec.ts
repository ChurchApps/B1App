import { test, expect, request, type Page } from "@playwright/test";
import { mobileLogoutButton } from "./helpers/mobile";
import { DEMO_CHURCH, SEED_PLAYLISTS } from "./helpers/fixtures";
import { getApi, apiCall } from "./helpers/api";

test.describe("Mobile content screens", () => {
  test("sermons screen loads with logged-in chrome", async ({ page }) => {
    await page.goto("/mobile/sermons");
    await expect(mobileLogoutButton(page)).toBeVisible();
  });

  test("sermons screen shows Recent and Series sections instead of tabs", async ({ page }) => {
    await page.goto("/mobile/sermons");
    await expect(page.getByRole("heading", { level: 1, name: "Sermons" })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("region", { name: "Recent" })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("region", { name: "Series" })).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(0);
  });

  test("sermons screen lists seeded playlist titles in All series", async ({ page }) => {
    await page.goto("/mobile/sermons");
    await page.getByRole("region", { name: "Series" }).getByRole("button", { name: "All series" }).click({ timeout: 15000 });
    await expect(page).toHaveURL(/view=series/);
    await expect(page.getByRole("heading", { level: 1, name: "All series" })).toBeVisible();
    await expect(page.locator("main")).toContainText(SEED_PLAYLISTS.SUNDAY_SERMONS.title, { timeout: 15000 });
    await page.getByRole("button", { name: /Back to Sermons/ }).click();
    await expect(page).not.toHaveURL(/view=series/);
  });

  test("All sermons slice searches across years", async ({ page }) => {
    await page.goto("/mobile/sermons");
    await page.getByRole("button", { name: "All sermons" }).click({ timeout: 15000 });
    await expect(page).toHaveURL(/view=all/);
    const search = page.getByRole("textbox", { name: /Search sermons/i });
    await search.fill("Power of Faith");
    await expect(page.locator("main").getByRole("link", { name: /The Power of Faith/i })).toBeVisible({ timeout: 15000 });
  });

  test("bible screen renders", async ({ page }) => {
    await page.goto("/mobile/bible");
    await expect(mobileLogoutButton(page)).toBeVisible();
  });

  test("bible screen shows the reader or the Bible.com fallback without crashing the reader", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto("/mobile/bible");
    // No YouVersion app key (local/CI) shows the fallback links; with one, the reader's toolbar.
    const fallback = page.getByRole("link", { name: "Open Bible.com" });
    const reader = page.locator("[data-yv-sdk]").first();
    await expect(fallback.or(reader)).toBeVisible({ timeout: 30000 });
    expect(errors.filter((e) => /YouVersion/i.test(e))).toEqual([]);
  });

  test("bible screen opens a linked passage over the saved one", async ({ page }) => {
    await page.goto("/mobile/bible");
    await page.evaluate(() => localStorage.setItem("b1.mobile.bible.selection", JSON.stringify({ book: "GEN", chapter: "1", versionId: 111 })));
    await page.goto("/mobile/bible?book=REV&chapter=21&verse=5-7");
    const fallback = page.getByRole("link", { name: "Open Bible.com" });
    const reader = page.locator("[data-yv-sdk]").first();
    await expect(fallback.or(reader)).toBeVisible({ timeout: 30000 });
    // The linked chapter becomes the member's last-read one; the translation stays theirs.
    await expect.poll(() => page.evaluate(() => localStorage.getItem("b1.mobile.bible.selection"))).toBe(JSON.stringify({ book: "REV", chapter: "21", versionId: 111 }));
    if (await reader.isVisible()) await expect(page.locator('.yv-v[v="5"]').first()).toHaveClass(/b1-verse-link/, { timeout: 20000 });
  });

  test("stream screen renders", async ({ page }) => {
    await page.goto("/mobile/stream");
    await expect(mobileLogoutButton(page)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: /Stream/ })).toContainText(/Live|Offline/, { timeout: 15000 });
    await expect(page.locator("#streamingAltTabs")).toHaveCount(0);
  });

  test("lessons screen renders", async ({ page }) => {
    await page.goto("/mobile/lessons");
    await expect(mobileLogoutButton(page)).toBeVisible();
  });

  // lessons.church's /login refuses framing; the tab hands the session over through the frameable /b1/login.
  test("lessons screen frames the lessons.church B1 handoff, not its login page", async ({ page }) => {
    await page.route(/lessons\.church\//, (route) => route.fulfill({ contentType: "text/html", body: "<h1>Lessons</h1>" }));
    await page.goto("/mobile/lessons");
    await expect(page.locator('iframe[title="Lessons"]')).toHaveAttribute("src", /lessons\.church\/b1\/login\?returnUrl=\/b1\/person&churchId=CHU00000001#jwt=/, { timeout: 30000 });
  });

  test("votd screen renders", async ({ page }) => {
    await page.goto("/mobile/votd");
    await expect(mobileLogoutButton(page)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Verse of the Day" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Share Verse of the Day" })).toBeVisible();
  });

  test("votd this week shows each verse in full and a tap opens that day's picture", async ({ page }) => {
    await page.goto("/mobile/votd");
    const week = page.getByRole("region", { name: "This week" });
    const rows = week.getByTestId("votd-week-row");
    await expect(rows).toHaveCount(3, { timeout: 15000 });
    const subtitle = rows.first().locator(".MuiTypography-root").last();
    await expect(subtitle).not.toHaveCSS("white-space", "nowrap");
    const reference = (await rows.first().locator(".MuiTypography-root").first().textContent())!.trim();
    await rows.first().click();
    const dialog = page.getByRole("dialog", { name: reference });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("img")).toHaveAttribute("src", /^https:\/\/votd\.org\/v1\/\d+\/(1x1|16x9|9x16)\.jpg$/);
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
  });

  test("votd past-day sheet can share the verse, share its picture and download it", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as any;
      w.__shared = [];
      Object.defineProperty(navigator, "canShare", { configurable: true, value: (data: any) => !!data?.files?.length });
      Object.defineProperty(navigator, "share", { configurable: true, value: async (data: any) => { w.__shared.push({ text: data.text, url: data.url, files: (data.files || []).map((f: File) => f.type) }); } });
    });
    await page.goto("/mobile/votd");
    await expect(page.getByRole("button", { name: "Download", exact: true })).toBeVisible({ timeout: 15000 });
    const rows = page.getByRole("region", { name: "This week" }).getByTestId("votd-week-row");
    await expect(rows).toHaveCount(3, { timeout: 15000 });
    const reference = (await rows.first().locator(".MuiTypography-root").first().textContent())!.trim();
    await rows.first().click();
    const dialog = page.getByRole("dialog", { name: reference });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Share", exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as any).__shared.length)).toBe(1);
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const day = Math.round((Date.UTC(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate()) - Date.UTC(yesterday.getFullYear(), 0, 0)) / 86400000);
    const textShare = await page.evaluate(() => (window as any).__shared[0]);
    expect(textShare.text).toContain(reference);
    expect(textShare.url).toMatch(new RegExp(`/v1/${day}/`));
    await dialog.getByRole("button", { name: "Share image" }).click();
    await expect.poll(() => page.evaluate(() => (window as any).__shared.length), { timeout: 20000 }).toBe(2);
    expect((await page.evaluate(() => (window as any).__shared[1])).files).toEqual(["image/jpeg"]);
    const downloadPromise = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "Download" }).click();
    expect((await downloadPromise).suggestedFilename()).toBe(`votd-${day}.jpg`);
  });

  test("votd past verses lists this year's days by month, newest first, and opens a day", async ({ page }) => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    test.skip(yesterday.getFullYear() !== new Date().getFullYear(), "No past verses on January 1");
    await page.goto("/mobile/votd");
    await page.getByRole("button", { name: "Past verses" }).click();
    await expect(page).toHaveURL(/view=past/);
    const month = yesterday.toLocaleDateString("en-US", { month: "long" });
    const section = page.getByRole("region", { name: month });
    await expect(section).toBeVisible({ timeout: 15000 });
    const rows = page.getByTestId("votd-past-row");
    await expect(rows).toHaveCount(Math.round((Date.UTC(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate()) - Date.UTC(yesterday.getFullYear(), 0, 0)) / 86400000), { timeout: 15000 });
    await expect(rows.first()).toContainText(yesterday.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }));
    await rows.first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("img")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Share image" })).toBeVisible();
    await dialog.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("region", { name: "This week" })).toBeVisible();
  });

  const captureShare = (page: Page) => page.addInitScript(() => {
    const w = window as any;
    w.__sharedFiles = null;
    Object.defineProperty(navigator, "canShare", { configurable: true, value: (data: any) => !!data?.files?.length });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: any) => {
        w.__sharedFiles = (data.files || []).map((f: File) => ({ name: f.name, type: f.type, size: f.size }));
        w.__sharedText = data.text;
      }
    });
  });

  test("votd shared before its text loads still names the verse", async ({ page }) => {
    await captureShare(page);
    // Never answered, so the page only has the reference.
    await page.route("**/content/bibles/**", () => { });
    await page.goto("/mobile/votd");
    await page.getByTestId("votd-share-image").click();
    await expect.poll(() => page.evaluate(() => (window as any).__sharedText), { timeout: 20000 }).toMatch(/\d+:\d+/);
  });

  test("votd share image hands the day's picture to the share sheet as a file", async ({ page }) => {
    await captureShare(page);
    await page.goto("/mobile/votd");
    const button = page.getByTestId("votd-share-image");
    await expect(button).toBeVisible({ timeout: 15000 });
    await expect(page.locator("main").getByText(/^“.+”$/).first()).toBeVisible({ timeout: 15000 });
    await button.click();
    await expect.poll(() => page.evaluate(() => (window as any).__sharedFiles), { timeout: 20000 }).not.toBeNull();
    const files = await page.evaluate(() => (window as any).__sharedFiles);
    expect(files).toHaveLength(1);
    expect(files[0].type).toBe("image/jpeg");
    expect(files[0].name).toBe("verse-of-the-day.jpg");
    expect(files[0].size).toBeGreaterThan(1000);
    expect(await page.evaluate(() => (window as any).__sharedText)).toMatch(/—/);
  });

  test("votd image route serves only real days and shapes", async ({ page }) => {
    const ok = await page.request.get("/mobile/votd-image/100/9x16");
    expect(ok.status()).toBe(200);
    expect(ok.headers()["content-type"]).toContain("image/jpeg");
    expect((await page.request.get("/mobile/votd-image/0/9x16")).status()).toBe(404);
    expect((await page.request.get("/mobile/votd-image/367/1x1")).status()).toBe(404);
    expect((await page.request.get("/mobile/votd-image/100/foo")).status()).toBe(404);
  });

  test("clicking a sermon playlist on /mobile/sermons drills into its sermons", async ({ page }) => {
    // Per b1-mobile/content/sermons.md, sermons screen lets you drill into a
    // playlist. SermonsPage routes to /mobile/playlist/<id> on click.
    await page.goto("/mobile/sermons?view=series");
    const row = page.locator("main").getByRole("link", { name: /Sunday Sermons 2025-2026/i });
    await row.waitFor({ state: "visible", timeout: 15000 });
    await row.click();
    await expect(page).toHaveURL(/\/mobile\/playlist\/PLY\d+/, { timeout: 15000 });
    await expect(page.getByRole("heading", { level: 1, name: SEED_PLAYLISTS.SUNDAY_SERMONS.title })).toBeVisible({ timeout: 15000 });
    await expect(page.locator("main")).toContainText(/The Power of Faith/i, { timeout: 15000 });
  });

  test("a series lists its newest sermon first and Play from start opens the oldest", async ({ page }) => {
    const api = await getApi("demo", "ContentApi");
    const contentUrl = (path: string) => `${process.env.API_BASE || "http://localhost:8084"}/content${path}`;
    // Other workers publish recent audio and image fixtures in Sunday Sermons.
    // Reserve Easter for this test so the first two rows belong to this pair.
    const playlistId = SEED_PLAYLISTS.EASTER.id;
    const marker = `Series order ${Date.now()}`;
    const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const saved = await apiCall(api, "post", contentUrl("/sermons"), [
      { churchId: api.churchId, title: `${marker} Older`, videoType: "youtube", videoData: "dQw4w9WgXcQ", publishDate: daysAgo(2), playlistId },
      { churchId: api.churchId, title: `${marker} Newer`, videoType: "youtube", videoData: "dQw4w9WgXcQ", publishDate: daysAgo(1), playlistId }
    ]);
    expect(saved.ok()).toBeTruthy();
    const sermonIds = ((await saved.json()) as { id: string }[]).map(({ id }) => id);
    try {
      await page.goto(`/mobile/playlist/${playlistId}`);
      const rows = page.getByRole("region", { name: "Sermons" }).getByRole("link");
      await expect(rows.first()).toContainText(`${marker} Newer`, { timeout: 15000 });
      await expect(rows.nth(1)).toContainText(`${marker} Older`);
      const oldestHref = await rows.last().getAttribute("href");
      await expect(page.getByRole("link", { name: "Play from start" })).toHaveAttribute("href", oldestHref!);
    } finally {
      for (const id of sermonIds) await apiCall(api, "delete", contentUrl(`/sermons/${id}`));
    }
  });

  test("sermon detail puts the player first with text-link verbs", async ({ page }) => {
    await page.goto("/mobile/sermons/SER00000001");
    await expect(page.getByRole("heading", { level: 1, name: /The Power of Faith/i })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("button", { name: /Watch Sermon/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Share$/ })).toBeVisible();
    await expect(page.getByRole("region", { name: "In this series" }).getByRole("link", { name: "All in series" })).toHaveAttribute("href", /\/mobile\/playlist\/PLY00000001/);
  });

  test("a sermon without its own image shows its series image", async ({ page }) => {
    const api = await getApi("demo", "ContentApi");
    const contentUrl = (path: string) => `${process.env.API_BASE || "http://localhost:8084"}/content${path}`;
    const unique = `No image sermon ${Date.now()}`;
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const saved = await apiCall(api, "post", contentUrl("/sermons"), [{ churchId: api.churchId, title: unique, videoType: "youtube", videoData: "dQw4w9WgXcQ", publishDate: yesterday, playlistId: SEED_PLAYLISTS.SUNDAY_SERMONS.id }]);
    expect(saved.ok()).toBeTruthy();
    const sermonId = (await saved.json())[0].id as string;
    try {
      await page.goto(`/mobile/sermons/${sermonId}`);
      await expect(page.getByRole("heading", { level: 1, name: unique })).toBeVisible({ timeout: 15000 });
      await expect(page.getByRole("button", { name: "Play sermon" }).locator("img")).toHaveAttribute("src", /sunday-sermons\.jpg/);
    } finally {
      await apiCall(api, "delete", contentUrl(`/sermons/${sermonId}`));
    }
  });

  test("an audio-only sermon plays and downloads its podcast audio", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const api = await getApi("demo", "ContentApi");
    const contentUrl = (path: string) => `${process.env.API_BASE || "http://localhost:8084"}/content${path}`;
    const unique = `Audio sermon ${Date.now()}`;
    const audioUrl = `https://example.com/${Date.now()}.mp3`;
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const saved = await apiCall(api, "post", contentUrl("/sermons"), [{ churchId: api.churchId, title: unique, audioUrl, publishDate: yesterday, playlistId: SEED_PLAYLISTS.SUNDAY_SERMONS.id }]);
    expect(saved.ok()).toBeTruthy();
    const sermonId = (await saved.json())[0].id as string;
    try {
      await page.goto(`/mobile/sermons/${sermonId}`);
      await expect(page.getByRole("heading", { level: 1, name: unique })).toBeVisible({ timeout: 15000 });
      await expect(page.getByRole("button", { name: /Watch Sermon/i })).toHaveCount(0);
      const download = page.getByRole("link", { name: "Download audio" });
      // The site's download route saves the file under the sermon title (ChurchAppsSupport#1712); example.com has no
      // audio, so it falls back to redirecting to the file.
      await expect(download).toHaveAttribute("href", `/api/sermons/download/CHU00000001/${sermonId}`);
      // Same-tab, so the browser saves the file instead of opening a tab (or, in the installed app, an outside browser window).
      await expect(download).not.toHaveAttribute("target");
      const redirect = await page.request.get((await download.getAttribute("href"))!, { maxRedirects: 0 });
      expect(redirect.status()).toBe(302);
      expect(redirect.headers()["location"]).toBe(audioUrl);
      await page.getByRole("button", { name: "Listen" }).click();
      await expect(page.getByTestId("sermon-audio")).toHaveAttribute("src", audioUrl);
      await expect(page.getByRole("button", { name: "Listen" })).toHaveCount(0);
    } finally {
      await apiCall(api, "delete", contentUrl(`/sermons/${sermonId}`));
    }
  });
});

// ChurchAppsSupport#1782: with B1Admin's "Add church name to shared Verse of the Day images" on, Share image adds the name.
test.describe.serial("Mobile votd church name", () => {
  const API = process.env.API_BASE || "http://localhost:8084";
  const BASE_URL = process.env.BASE_URL || "http://grace.localtest.me:3301";

  const setVotdChurchName = async (on: boolean) => {
    const ctx = await request.newContext();
    const login = await (await ctx.post(`${API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const headers = { Authorization: `Bearer ${(login.userChurches as { church?: { id: string }; jwt: string }[]).find((c) => c.church?.id === DEMO_CHURCH.ID)!.jwt}` };
    const all = (await (await ctx.get(`${API}/membership/settings`, { headers })).json()) as { keyName: string }[];
    const row = all.find((s) => s.keyName === "mobileVotdChurchName") || { churchId: DEMO_CHURCH.ID, keyName: "mobileVotdChurchName" };
    const res = await ctx.post(`${API}/membership/settings`, { headers, data: [{ ...row, public: 1, value: `${on}` }] });
    expect(res.ok()).toBeTruthy();
    await ctx.post(`${BASE_URL}/api/revalidate/${DEMO_CHURCH.SUBDOMAIN}`);
    await ctx.dispose();
  };

  // Shares today's picture and returns the shared bytes next to the plain picture from the same-origin proxy.
  const shareToday = async (page: import("@playwright/test").Page) => {
    type Shared = { files: { name: string; type: string; bytes: number[] }[] };
    await page.addInitScript(() => {
      const w = window as unknown as { __shared: Shared[] };
      w.__shared = [];
      Object.defineProperty(navigator, "canShare", { configurable: true, value: (data?: ShareData) => !!data?.files?.length });
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (data: ShareData) => {
          const files = await Promise.all((data.files || []).map(async (f: File) => ({ name: f.name, type: f.type, bytes: Array.from(new Uint8Array(await f.arrayBuffer())) })));
          w.__shared.push({ files });
        }
      });
    });
    await page.goto("/mobile/votd");
    await page.getByTestId("votd-share-image").click({ timeout: 15000 });
    await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: Shared[] }).__shared.length), { timeout: 20000 }).toBe(1);
    const shared = (await page.evaluate(() => (window as unknown as { __shared: Shared[] }).__shared[0])).files;
    expect(shared).toHaveLength(1);
    expect(shared[0].name).toBe("verse-of-the-day.jpg");
    expect(shared[0].type).toBe("image/jpeg");
    const { day, shape } = await page.evaluate(() => {
      const now = new Date();
      const d = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) / 86400000);
      const ratio = window.innerWidth / window.innerHeight;
      const diffs = { "1x1": Math.abs(ratio - 1), "16x9": Math.abs(ratio - 1.777), "9x16": Math.abs(ratio - 0.5625) };
      const s = diffs["16x9"] < diffs["1x1"] ? "16x9" : diffs["9x16"] < diffs["1x1"] ? "9x16" : "1x1";
      return { day: d, shape: s };
    });
    const plain = await page.request.get(`/mobile/votd-image/${day}/${shape}`);
    expect(plain.ok()).toBeTruthy();
    return { shared: Buffer.from(shared[0].bytes), plain: await plain.body() };
  };

  test("off by default: Share image sends the picture unchanged", async ({ page }) => {
    await setVotdChurchName(false);
    const { shared, plain } = await shareToday(page);
    expect(shared.equals(plain)).toBe(true);
  });

  test("on: Share image adds the church name to the picture", async ({ page }) => {
    await setVotdChurchName(true);
    try {
      const { shared, plain } = await shareToday(page);
      expect(shared.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))).toBe(true);
      expect(shared.equals(plain)).toBe(false);
    } finally {
      await setVotdChurchName(false);
    }
  });
});
