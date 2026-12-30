import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/today");
});

test("the formulas reproduce the sample figures", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good to go. 5 points over your usual.");
  await expect(page.getByRole("img", { name: "Readiness 82 out of 100" })).toBeVisible();
  const card = (name: string) => page.getByRole("region", { name, exact: true });
  for (const [name, text] of [["HRV", "Your normal is 54 to 70"], ["Resting HR", "Your normal is 49 to 55"], ["Sleep", "36 min short of your goal"], ["Water", "1.4 of 2.4 L"], ["Steps", "8.4k yesterday"]] as const)
    await expect(card(name)).toContainText(text);
});

test("every chart answers the pointer", async ({ page }) => {
  for (const name of ["Energy through the day", "HRV", "Resting HR", "Steps"]) {
    const plot = page.getByRole("region", { name, exact: true }).locator(".touch-pan-y");
    await plot.scrollIntoViewIfNeeded();
    await plot.hover();
    await expect(plot.locator("[data-tip]")).toBeVisible();
  }
});

test("Z enlarges the card under the pointer and Esc puts it back", async ({ page }) => {
  const card = page.getByRole("region", { name: "HRV", exact: true });
  await card.hover();
  const before = (await card.boundingBox())!;
  await page.keyboard.press("z");
  await expect.poll(async () => (await card.boundingBox())!.width).toBeGreaterThanOrEqual(before.width * 1.05);
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await card.boundingBox())!.width).toBeCloseTo(before.width, 0);
});

test("the entrance ends with every card in place", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await page.waitForTimeout(2500);
  const left = await page.locator("[data-card]").evaluateAll((els) => els.filter((e) => getComputedStyle(e).opacity !== "1" || getComputedStyle(e).transform !== "none").length);
  expect(left).toBe(0);
});
