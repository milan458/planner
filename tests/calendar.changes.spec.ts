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
