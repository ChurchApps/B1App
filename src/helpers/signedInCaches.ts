import { del } from "idb-keyval";

export const MOBILE_QUERY_CACHE_KEY = "b1-mobile-query-cache";

// The service worker keys what it stores by URL alone, so signed-in API responses and pages must go when the
// person signs out or the next person on this device could be served them. Only the precached build files stay,
// plus B1Admin's offline screen, which shares the origin on self-hosted installs.
export async function clearSignedInCaches(): Promise<void> {
  await Promise.allSettled([
    // Wrapped because del() throws straight away when the browser has IndexedDB blocked.
    (async () => del(MOBILE_QUERY_CACHE_KEY))(),
    (async () => {
      if (typeof caches === "undefined") return;
      const names = await caches.keys();
      await Promise.all(names.filter((name) => !name.includes("-precache-") && !name.startsWith("b1admin-")).map((name) => caches.delete(name)));
    })()
  ]);
}
