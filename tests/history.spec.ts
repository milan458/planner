import { expect, test, type Page } from "@playwright/test";

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: "reduce" }));

test("trends: each range changes every chart, and pointing shows a value", async ({ page }) => {
  await page.goto("/trends");
  await expect(page.getByRole("link", { name: "3 months" })).toHaveAttribute("aria-current", "true");
  for (const [name, tip] of [["1 month", / · \d+ ms$/], ["12 months", /^Week of /]] as const) {
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "true");
    await card(page, "HRV").getByRole("img").hover();
    await expect(card(page, "HRV").locator("[data-tip]")).toHaveText(tip);
    await page.mouse.move(0, 0);
  }
  await page.goto("/trends?range=nonsense");
  await expect(page.getByRole("link", { name: "3 months" })).toHaveAttribute("aria-current", "true");
});

test("sleep: a night can be picked, and older nights reached", async ({ page }) => {
  await page.goto("/sleep");
  await expect(card(page, "Wednesday, December 30")).toContainText("7h 24m");
  await card(page, "Nights").getByRole("link", { name: /December 25/ }).click();
  await expect(card(page, "Friday, December 25")).toBeVisible();
  await card(page, "Friday, December 25").getByRole("link", { name: "Night before" }).click();
  await expect(card(page, "Thursday, December 24")).toBeVisible();
  await card(page, "Nights").getByRole("link", { name: "Earlier nights" }).click();
  await expect(card(page, "Wednesday, December 16")).toBeVisible();
  await page.goto("/sleep?night=2026-02-31");
  await expect(card(page, "Wednesday, December 30")).toBeVisible();
});

test("review: opens on the last finished week, and other weeks can be reached", async ({ page }) => {
  await page.goto("/review");
  await expect(page.getByText("Dec 21 to Dec 27")).toBeVisible();
  await expect(card(page, "Check-ins")).toContainText("6 of 7 days logged");
  await page.getByRole("link", { name: "Week after" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("This week so far.");
  await expect(card(page, "Planned sessions")).toContainText("To do");
  await page.goto("/review?week=2026-11-18");
  await expect(page.getByText("Nov 16 to Nov 22")).toBeVisible();
  await expect(card(page, "One thing to try")).toHaveCount(0);
  await page.getByRole("link", { name: "Latest" }).click();
  await expect(page.getByText("Dec 21 to Dec 27")).toBeVisible();
  await page.goto("/review?week=2027-03-01");
  await expect(page.getByText("Dec 21 to Dec 27")).toBeVisible();
});
