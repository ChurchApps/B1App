import { test, expect } from "@playwright/test";

const ADULT_BIBLE = "GRP00000004";
const MENS_STUDY = "GRP00000016";
const CREATION_ID = "LSN00000001";
const PROVIDER_PATH = "/lessons/PGM00000001/STU00000001/LSN00000001/VEN00000002";

function daysAgoYmd(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

test.describe("Group take-home card", () => {
  test("member of a lesson-associated group sees this week's lesson", async ({ page }) => {
    // Keep membership real, but give this browser its own plan and lesson.
    // No shared plan inserts or edits to the LessonsApi catalog.
    const bottomLine = "A promise to remember";
    await page.route(`**/membership/groups/${ADULT_BIBLE}/plans`, route => route.fulfill({ json: [{ id: "PLAfixture1", serviceDate: daysAgoYmd(1), providerId: "lessonschurch", providerPlanId: PROVIDER_PATH }] }));
    await page.route(/\/lessons\/public\/ids/, async route => {
      const ids = new URL(route.request().url()).searchParams.get("ids")?.split(",");
      expect(ids).toContain(CREATION_ID);
      await route.fulfill({
        json: [
          {
            id: CREATION_ID,
            bottomLine,
            verse: "Genesis 9:13 — I have set my rainbow in the clouds.",
            parentQuestion: "What is one promise God has kept in our family?",
            parentNote: "Pray together tonight."
          }
        ]
      });
    });

    await page.goto(`/mobile/groups/${ADULT_BIBLE}`);
    const card = page.getByTestId("group-lesson-take-home");
    await expect(card).toBeVisible({ timeout: 20000 });
    await expect(card.getByText("This week's lesson")).toBeVisible();
    await expect(card.getByText(bottomLine)).toBeVisible();
    await expect(card.getByText(/Genesis 9:13/)).toBeVisible();
    await expect(card.getByText(/What is one promise God has kept/)).toBeVisible();
    await expect(card.getByText(/Pray together tonight/)).toBeVisible();
  });

  test("group with no lesson plans shows no take-home card", async ({ page }) => {
    await page.goto(`/mobile/groups/${MENS_STUDY}`);
    await expect(page.locator("main")).toContainText(/Men'?s Bible Study/i, { timeout: 15000 });
    await expect(page.getByTestId("group-lesson-take-home")).toHaveCount(0);
  });
});
