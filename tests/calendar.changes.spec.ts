import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { tile } from "./tile";

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test.beforeEach(({ page }) => page.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/png", body: tile })));

test("plan a session, see it on the grid, and remove it", async ({ page }) => {
  await page.goto("/calendar?day=2026-12-31");
  const day = card(page, "Thursday, December 31");
  await day.getByText("Plan a session").click();
  await day.getByLabel("Kind of session").selectOption("swim");
  await day.getByLabel("Name").fill("Pool laps");
  await day.getByLabel("Distance in km").fill("1.5");
  await day.getByLabel("Length in minutes").fill("40");
  await day.getByLabel("Start time").fill("07:30");
  await day.getByRole("button", { name: "Add to plan" }).click();
  await expect(day).toContainText("Planned for 7:30 AM · 1.5 km · 40m");
  await expect(card(page, "Month")).toContainText("Pool laps");
  await page.reload();
  await day.getByRole("button", { name: "Remove Pool laps" }).click();
  await expect(card(page, "Month")).not.toContainText("Pool laps");
});

test("type in a strength set, then remove it", async ({ page }) => {
  await page.goto("/calendar?day=2026-12-28");
  const day = card(page, "Monday, December 28");
  await day.getByLabel("Exercise").fill("Leg curl");
  await day.getByLabel("Sets", { exact: true }).fill("3");
  await day.getByLabel("Reps").fill("12");
  await day.getByLabel("Weight in kg").fill("32.5");
  await day.getByLabel("Weight in kg").press("Enter");
  await expect(day).toContainText("3 × 12 · 32.5 kg");
  await expect(day.getByLabel("Exercise")).toHaveValue("");
  await page.reload();
  await day.getByRole("button", { name: "Remove Leg curl" }).click();
  await expect(day).not.toContainText("Leg curl");
});

test("your own events sit beside the plan, a clash is said, and the plan saves as a file", async ({ page }) => {
  await page.goto("/calendar?day=2027-01-02");
  await expect(card(page, "Month")).toContainText("Your calendar");
  await expect(card(page, "Month")).toContainText("Brunch");
  const day = card(page, "Saturday, January 2");
  await expect(day).toContainText("Long run");
  await expect(day).toContainText("Overlaps Brunch, 10:00 AM to 11:30 AM.");
  await day.locator("summary", { hasText: "Move" }).click();
  await day.getByLabel(/New day/).fill("2027-01-08");
  await day.getByRole("button", { name: "Move here" }).click();
  await expect(day).not.toContainText("Overlaps");
  await page.goto("/calendar?day=2027-01-08");
  await expect(card(page, "Friday, January 8")).not.toContainText("Overlaps");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Save my plan as a calendar file" }).click()]);
  expect(file.suggestedFilename()).toBe("dayline-plan.ics");
  const text = readFileSync(await file.path(), "utf8");
  expect(text.match(/BEGIN:VEVENT/g)!.length).toBeGreaterThan(20);
  expect(text).toContain("SUMMARY:Tempo run");
  expect(text).not.toContain("Brunch");
  const moved = card(page, "Friday, January 8");
  await moved.locator("summary", { hasText: "Move" }).last().click();
  await moved.getByLabel(/New day for Long run/).fill("2027-01-02");
  await moved.getByRole("button", { name: "Move here" }).last().click();
  await expect(moved).not.toContainText("Long run");
});
