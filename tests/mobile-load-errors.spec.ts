import { test, expect } from "@playwright/test";

// A failed load used to look like an empty one: "no gifts", "nothing scheduled", "person not found".
const SCREENS: { name: string; path: string; api: RegExp }[] = [
  { name: "registrations", path: "/mobile/registrations", api: /\/content\/registrations\/person\// },
  { name: "serving", path: "/mobile/plans", api: /\/doing\/assignments\/my/ },
  { name: "check-in", path: "/mobile/checkin", api: /\/attendance\/services/ },
  { name: "giving", path: "/mobile/donate", api: /\/giving\/donations\/my/ },
  { name: "a person", path: "/mobile/community/PER00000056", api: /\/membership\/people\/PER00000056$/ },
  { name: "a group", path: "/mobile/groups/GRP00000029", api: /\/membership\/groups\// }
];

for (const s of SCREENS) {
  test(`${s.name}: a failed load offers Retry, and Retry recovers`, async ({ page }) => {
    let down = true;
    await page.route(s.api, (route) => (down ? route.fulfill({ status: 500, json: { error: "down" } }) : route.continue()));
    await page.goto(s.path);
    const error = page.getByTestId("load-error").filter({ visible: true }).first();
    await expect(error).toBeVisible({ timeout: 45000 });
    down = false;
    await error.getByRole("button").click();
    await expect(page.getByTestId("load-error").filter({ visible: true })).toHaveCount(0, { timeout: 30000 });
  });
}

test("a person who really isn't there still says so", async ({ page }) => {
  await page.goto("/mobile/community/PER-NOPE");
  await expect(page.locator("main")).toContainText(/not found/i, { timeout: 45000 });
  await expect(page.getByTestId("load-error")).toHaveCount(0);
});
