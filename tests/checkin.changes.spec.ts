import { readdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const start = {
  waterMl: 1400, proteinG: 92, supplements: [true, false, false, false],
  cups: [{ t: 8, mg: 95 }, { t: 12.5, mg: 63 }], bedtime: 22.75, wake: 6.75, energy: 4,
};
const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const saved = (page: Page) => page.waitForResponse((r) => r.url().endsWith("/api/checkin") && r.status() === 204);

test.beforeEach(async ({ page, request }) => {
  expect((await request.put("/api/checkin", { data: { date: "2026-12-30", checkin: start } })).status()).toBe(204);
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("every control works by keyboard, and the day survives a reload", async ({ page }) => {
  await page.goto("/check-in");
  const water = card(page, "Water");
  await water.getByRole("button", { name: "+ 250 ml" }).press("Enter");
  await expect(water).toContainText("1.6"); // 1650 ml
  await water.getByRole("button", { name: "Remove 250" }).press("Enter");
  await water.getByLabel("Millilitres of water").fill("1000");
  await water.getByLabel("Millilitres of water").press("Enter");
  await expect(water).toContainText("2.4");

  const tonight = card(page, "Tonight");
  await tonight.getByRole("slider", { name: "Bedtime" }).press("ArrowRight");
  await expect(tonight.getByLabel("Bedtime", { exact: true }).last()).toHaveValue("23:00");
  await tonight.getByRole("slider", { name: "Wake time" }).press("ArrowLeft");
  await expect(tonight).toContainText("30m under your 8 hours");
  await tonight.locator('input[type="time"]').first().fill("22:30");
  await expect(tonight).toContainText("Right on your 8 hours");

  const energy = card(page, "Energy");
  await energy.getByRole("slider").press("5");
  await expect(energy).toContainText("Great");
  await energy.getByRole("slider").press("ArrowLeft");
  await expect(energy).toContainText("Good");

  for (const name of ["Magnesium", "Omega-3", "Creatine"]) await page.getByRole("button", { name }).press("Space");
  await expect(card(page, "Supplements")).toContainText("4 of 4");

  const protein = card(page, "Protein");
  await protein.getByRole("button", { name: "+30 grams" }).press("Enter");
  await protein.getByLabel("Grams of protein").fill("18");
  await protein.getByLabel("Grams of protein").press("Enter");
  await expect(protein).toContainText("140");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("All done. 3 of 3 daily goals done.");

  const caffeine = card(page, "Caffeine");
  await caffeine.getByRole("button", { name: "Remove 63 milligrams" }).press("Enter");
  await caffeine.getByRole("button", { name: "Tea" }).press("Enter");
  await caffeine.getByLabel("Milligrams of caffeine").fill("80");
  await caffeine.getByLabel("Time you had it").fill("10:00");
  await caffeine.getByLabel("Time you had it").press("Enter");
  const last = saved(page);
  await expect(caffeine.getByRole("button", { name: /Remove 80 milligrams at 10:00 AM/ })).toBeAttached();
  await last;

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("All done. 3 of 3 daily goals done.");
  await expect(card(page, "Caffeine").getByRole("button", { name: /^Remove/ })).toHaveCount(3);
  await expect(card(page, "Tonight").locator('input[type="time"]').first()).toHaveValue("22:30");

  await page.getByRole("link", { name: "Today" }).click();
  await expect(card(page, "Water")).toContainText("2.4 of 2.4 L");
});

test("the bedtime dial can be dragged", async ({ page }) => {
  await page.goto("/check-in");
  const knob = card(page, "Tonight").getByRole("slider", { name: "Bedtime" });
  const dial = (await card(page, "Tonight").locator("svg").first().boundingBox())!;
  const box = (await knob.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(dial.x + dial.width / 2, dial.y + 10, { steps: 4 }); // straight up is midnight
  await page.mouse.up();
  await expect(knob).toHaveAttribute("aria-valuetext", "12:00 AM");
});

test("three.js loads on Check-in and nowhere else", async ({ page }) => {
  const dir = ".next/static/chunks";
  const chunk = readdirSync(dir).find((f) => f.endsWith(".js") && readFileSync(`${dir}/${f}`, "utf8").includes("THREE.WebGLRenderer"))!;
  expect(chunk).toBeTruthy();
  let asked = 0;
  page.on("request", (r) => void (asked += r.url().includes(chunk) ? 1 : 0));
  for (const name of ["today", "sleep", "body", "training", "plan", "routes", "trends", "review", "calendar", "sources"]) {
    await page.goto(`/${name}`);
    await page.waitForLoadState("networkidle");
  }
  expect(asked).toBe(0);
  await page.goto("/check-in");
  await expect.poll(() => asked).toBeGreaterThan(0);
  await expect(page.locator("canvas")).toHaveCount(3);
  await expect(page.locator("[data-flat]")).toHaveCount(0);
});

test("without WebGL the objects are drawn flat and the controls still work", async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : (get as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof get;
  });
  await page.goto("/check-in");
  await expect(page.locator("[data-flat]")).toHaveCount(3);
  await page.getByRole("button", { name: "Magnesium" }).click();
  await page.getByRole("button", { name: "+ 250 ml" }).click();
  await expect(card(page, "Supplements")).toContainText("2 of 4");
  await expect(card(page, "Water")).toContainText("1.6");
  await page.screenshot({ path: "screenshots/desktop-check-in-flat.png", fullPage: true });
});

test("a forgotten day can be filled in later, without touching today", async ({ page }) => {
  await page.goto("/check-in");
  const forgotten = card(page, "Days").getByRole("link", { name: /December 27/ });
  await expect(forgotten).toContainText("Not logged");
  await forgotten.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sunday, December 27. Nothing logged yet.");
  await expect(card(page, "The morning after")).toContainText("Your score the next morning");
  const done = saved(page);
  await card(page, "Water").getByRole("button", { name: "+ 250 ml" }).click();
  await done;
  const cup = saved(page);
  await card(page, "Caffeine").getByLabel("Time you had it").fill("16:00");
  await card(page, "Caffeine").getByRole("button", { name: "Espresso" }).click();
  await cup;
  await expect(card(page, "Caffeine").getByRole("button", { name: "Remove 63 milligrams at 4:00 PM" })).toBeAttached();
  await expect(forgotten).toContainText("0.3 L, 0 g");
  await expect(forgotten).toContainText("63 mg caffeine");

  // Leaving at once, before the save timer, must not lose the change.
  await card(page, "Water").getByRole("button", { name: "+ 250 ml" }).click();
  await card(page, "Days").getByRole("link", { name: /December 30/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Check in.");
  await expect(card(page, "Water")).toContainText("1.4");
  await expect(forgotten).toContainText("0.5 L");
  await page.goBack();
  await expect(card(page, "Water")).toContainText("0.5");

  await card(page, "Days").getByRole("link", { name: "Earlier days" }).click();
  await expect(card(page, "Days").getByRole("link", { name: /December 23/ })).toHaveAttribute("aria-current", "date");
});

test("a day in the future or a nonsense day falls back to today", async ({ page }) => {
  for (const day of ["2027-01-05", "2026-02-31", "x"]) {
    await page.goto(`/check-in?day=${day}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Check in.");
  }
});

test("bad or foreign saves are refused", async ({ request, page }) => {
  expect((await request.put("/api/checkin", { data: { date: "2020-01-01", checkin: start } })).status()).toBe(400);
  expect((await request.put("/api/checkin", { data: { date: "2026-12-31", checkin: start } })).status()).toBe(400);
  expect((await request.put("/api/checkin", { data: { date: "2026-11-31", checkin: start } })).status()).toBe(400);
  expect((await request.put("/api/checkin", { data: { date: "2026-12-30", checkin: { waterMl: "lots" } } })).status()).toBe(400);
  expect((await request.put("/api/checkin", { headers: { "content-type": "text/plain" }, data: "{}" })).status()).toBe(415);
  expect((await request.get("/today", { headers: { host: "evil.example" } })).status()).toBe(404);
  await page.goto("/check-in");
  await expect(card(page, "Water")).toContainText("1.4");
});
