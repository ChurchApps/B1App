import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clearSignedInCaches, jwtIsLive, jwtUserId, usableSession, type SavedSession } from "../../src/helpers/signedInCaches.ts";

it("sign-out drops everything the service worker stored for the person and keeps the app's own files", async () => {
  const names = new Set(["serwist-precache-v2-https://grace.b1.church/", "b1admin-offline-v1", "api-content", "api-config", "pages-mobile", "church-images", "cross-origin"]);
  Object.defineProperty(globalThis, "caches", { configurable: true, value: { keys: async () => [...names], delete: async (n: string) => names.delete(n) } });
  // Node has no IndexedDB, so this also checks that one store failing does not stop the other from being cleared.
  await clearSignedInCaches();
  assert.deepEqual([...names], ["serwist-precache-v2-https://grace.b1.church/", "b1admin-offline-v1"]);
});

describe("saved session", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  const jwt = (claims: object) => ["h", Buffer.from(JSON.stringify(claims)).toString("base64url"), "s"].join(".");
  const saved = { userId: "U1", sdSlug: "grace", savedAt: now - 60000, user: { id: "U1" }, userChurches: [], userChurch: { church: { id: "C1" } }, person: null } as unknown as SavedSession;

  it("opens only for the person this device is signed in as", () => {
    assert.equal(usableSession(saved, "U1", "Grace", now), saved);
    assert.equal(usableSession(saved, "U2", "grace", now), null, "someone else signed in since");
    assert.equal(usableSession(saved, "", "grace", now), null, "signed out");
    assert.equal(usableSession(saved, "U1", "other", now), null, "another church");
    assert.equal(usableSession({ ...saved, savedAt: now - 8 * 86400000 }, "U1", "grace", now), null, "too old");
    assert.equal(usableSession(undefined, "U1", "grace", now), null);
  });

  it("reads who a token is for and whether it still works", () => {
    assert.equal(jwtUserId(jwt({ id: "U1" })), "U1");
    assert.equal(jwtUserId("nonsense"), "");
    assert.equal(jwtUserId(undefined), "");
    assert.equal(jwtIsLive(jwt({ exp: now / 1000 + 3600 }), now), true);
    assert.equal(jwtIsLive(jwt({ exp: now / 1000 - 1 }), now), false);
    assert.equal(jwtIsLive(undefined, now), false);
  });
});
