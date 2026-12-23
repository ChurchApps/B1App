import { test, expect, type Page } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

const readPersistedQueryKeys = (page: Page) => page.evaluate(() => new Promise<string[]>((resolve) => {
  const req = indexedDB.open("keyval-store");
  req.onerror = () => resolve([]);
  req.onsuccess = () => {
    const db = req.result;
    if (!db.objectStoreNames.contains("keyval")) { db.close(); resolve([]); return; }
    const get = db.transaction("keyval", "readonly").objectStore("keyval").get("b1-mobile-query-cache");
    get.onsuccess = () => {
      db.close();
      resolve((get.result?.clientState?.queries || []).map((q: { queryKey: unknown }) => JSON.stringify(q.queryKey)));
    };
    get.onerror = () => { db.close(); resolve([]); };
  };
}));

test("mobile logout clears the persisted query cache", async ({ page }) => {
  await page.goto("/mobile/login");
  await page.locator('input[type="email"]').first().fill("demo@b1.church");
  await page.locator('input[type="password"]').first().fill("password");
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL(/\/mobile\/dashboard/, { timeout: 30000 });

  await page.goto("/mobile/groups");
  await expect.poll(async () => (await readPersistedQueryKeys(page)).some((k) => k.includes("my-groups")), { timeout: 20000 }).toBe(true);

  await page.goto("/mobile/logout");
  await page.waitForURL((url) => !url.pathname.includes("/logout"), { timeout: 15000 });
  await expect.poll(async () => (await readPersistedQueryKeys(page)).some((k) => k.includes("my-groups")), { timeout: 10000 }).toBe(false);
});

for (const path of ["/mobile/logout", "/logout"]) {
  test(`${path} clears signed-in responses the service worker stored`, async ({ page }) => {
    // Cache storage only exists on secure origins and the suite's host is plain http, so stand in for it.
    // tests/unit/signedInCaches.test.ts covers which caches stay.
    await page.addInitScript(() => {
      const read = (): string[] => JSON.parse(localStorage.getItem("test-caches") || "[]");
      const fake = { keys: async () => read(), delete: async (name: string) => { localStorage.setItem("test-caches", JSON.stringify(read().filter((n) => n !== name))); return true; } };
      Object.defineProperty(window, "caches", { configurable: true, value: fake });
    });
    await page.goto("/mobile/login");
    await page.evaluate(() => localStorage.setItem("test-caches", JSON.stringify(["api-content", "pages-mobile", "serwist-precache-v2-test"])));
    await page.goto(path);
    await page.waitForURL((url) => !url.pathname.includes("/logout"), { timeout: 15000 });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("test-caches")), { timeout: 10000 }).toBe('["serwist-precache-v2-test"]');
  });
}
