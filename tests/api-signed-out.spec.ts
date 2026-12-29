import { test, expect } from "@playwright/test";

/** One private address from each part of the Api. None may answer someone who isn't signed in. */
const API = process.env.API_BASE || "http://localhost:8084";
const PRIVATE = [
  "/membership/people",
  "/membership/users/search",
  "/membership/auditlogs",
  "/giving/donations",
  "/attendance/visits/checkin",
  "/messaging/privatemessages",
  "/content/files",
  "/doing/tasks"
];

test.describe("Private addresses refuse someone who isn't signed in", () => {
  for (const path of PRIVATE) {
    test(path, async ({ playwright }) => {
      const signedOut = await playwright.request.newContext({ storageState: { cookies: [], origins: [] } });
      const res = await signedOut.get(API + path);
      expect(res.status()).toBe(401);
      await signedOut.dispose();
    });
  }
});
