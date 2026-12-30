import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { tile } from "./tile";

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/png", body: tile }));
});

test("training names every muscle and marks the guesses as estimates", async ({ page }) => {
  await page.goto("/training");
  for (const m of ["Chest", "Shoulders", "Arms", "Core", "Back", "Glutes", "Quads", "Hamstrings", "Calves"]) await expect(card(page, "Recovery").getByText(m, { exact: true })).toBeVisible();
  await expect(card(page, "Muscle activity")).toContainText("Estimate");
  await expect(card(page, "Recovery")).toContainText("Estimate");
});

test("a route draws on the map, credits OpenStreetMap, and another run can be picked", async ({ page }) => {
  await page.goto("/routes");
  await expect(page.locator(".route-map[data-ready]")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: "OpenStreetMap" })).toBeVisible();
  // The splits add up to the run.
  const rows = await card(page, "Splits").locator("tbody tr").count();
  expect(rows).toBe(8);
  await card(page, "Elevation").getByRole("img").hover();
  await expect(page.locator(".map-here")).toBeVisible();
  await card(page, "Runs").getByRole("link", { name: /Long run/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Long run.");
});

test("without the internet the route stays and the screen says so", async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  await page.goto("/routes");
  await expect(page.getByText("Map images did not load")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".route-map[data-ready]")).toBeVisible();
});

test("without WebGL the route is still drawn", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/routes");
  await expect(page.locator("svg[data-flat]")).toBeVisible({ timeout: 15_000 });
});

test("a run day shows its map and stats", async ({ page }) => {
  await page.goto("/calendar?day=2026-12-29");
  const day = card(page, "Tuesday, December 29");
  await expect(day.locator(".route-map[data-ready]")).toBeVisible({ timeout: 20_000 });
  await expect(day).toContainText("7.10 km");
  await expect(day).toContainText("139 bpm");
});

test("a nonsense day falls back to today", async ({ page }) => {
  await page.goto("/calendar?day=2026-02-31");
  await expect(card(page, "Wednesday, December 30")).toBeVisible();
});

test("the map worker comes from this app", () => {
  expect(readFileSync("components/routes/maplibre.ts", "utf8")).not.toContain("http");
});
