import assert from "node:assert/strict";
import { it } from "node:test";
import { clearSignedInCaches } from "../../src/helpers/signedInCaches.ts";

it("sign-out drops everything the service worker stored for the person and keeps the app's own files", async () => {
  const names = new Set(["serwist-precache-v2-https://grace.b1.church/", "b1admin-offline-v1", "api-content", "api-config", "pages-mobile", "church-images", "cross-origin"]);
  Object.defineProperty(globalThis, "caches", { configurable: true, value: { keys: async () => [...names], delete: async (n: string) => names.delete(n) } });
  // Node has no IndexedDB, so this also checks that one store failing does not stop the other from being cleared.
  await clearSignedInCaches();
  assert.deepEqual([...names], ["serwist-precache-v2-https://grace.b1.church/", "b1admin-offline-v1"]);
});
