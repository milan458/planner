import { createServer } from "node:http";
import { spawn, type ChildProcess } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { addDays, dateRange } from "../lib/date";
import { Brand, TODAY, truth } from "./sync/brands";
import { makeHome } from "./sync/setup";
import { tile } from "./tile";

const PORT = 3419;
const url = (path: string) => `http://127.0.0.1:${PORT}${path}`;
const brand = new Brand("garmin");
const home = makeHome();
let server: ChildProcess;

test.describe.configure({ mode: "serial" });
test.beforeAll(async () => {
  await brand.start();
  Object.assign(home.env, { DAYLINE_TEST_GARMIN: brand.url, DAYLINE_TEST_CALENDAR: "1", DAYLINE_PORT: String(PORT) });
  delete home.env.DAYLINE_DEMO;
  server = spawn(process.execPath, ["scripts/next.mjs", "start"], { env: home.env, stdio: "ignore" });
  await expect.poll(() => fetch(url("/today")).then((r) => r.status, () => 0), { timeout: 20_000 }).toBe(200);
});
test.afterAll(() => {
  server.kill();
  brand.stop();
});

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
async function look(page: Page, label: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/png", body: tile }));
  for (const [size, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]] as const) {
    await page.setViewportSize({ width, height });
    for (const name of ["today", "check-in", "sleep", "body", "training", "plan", "routes", "trends", "review", "calendar", "sources"]) {
      const problems: string[] = [];
      const note = (m: { type(): string; text(): string }) => m.type() === "error" && problems.push(m.text());
      page.on("console", note);
      await page.goto(url(`/${name}`));
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `screenshots/${label}-${size}-${name}.png`, fullPage: true });
      expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth), `${name} ${size}`).toBe(true);
      expect(await page.locator("body").innerText()).not.toMatch(/NaN|undefined|Infinity|null/);
      expect(problems, `${name} ${size}`).toEqual([]);
      page.off("console", note);
    }
  }
}
const showMine = async (page: Page) => {
  await page.goto(url("/sources"));
  await page.getByRole("button", { name: "Show my own data" }).click();
  await expect(page.getByRole("button", { name: "Show sample data" })).toBeVisible();
};

test("with nothing connected it shows sample data and says so, and an empty real view invents nothing", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(url("/today"));
  await expect(page.getByText("Sample data")).toBeVisible();
  await showMine(page);
  await look(page, "empty");
  await page.goto(url("/today"));
  await expect(page.getByText("No data yet")).toBeVisible();
  for (const name of ["Readiness", "HRV", "Resting HR", "Sleep", "Steps"]) expect(await card(page, name).innerText(), name).not.toMatch(/\b0\b/);
});

test("nothing connected: no guess and no zero", async ({ page }) => {
  await page.goto(url("/check-in"));
  await expect(card(page, "Tomorrow")).toContainText("there is none yet");
  await page.goto(url("/calendar"));
  await expect(card(page, "Month distance")).toContainText("–");
  await page.goto(url("/trends"));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("No history yet.");
  for (const name of ["HRV", "Resting HR", "Sleep", "Readiness", "Steps", "Training"]) await expect(card(page, name).locator(".num")).toHaveText("–");
  await page.goto(url("/sleep"));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("No sleep recorded yet.");
  await page.goto(url("/review"));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Nothing recorded.");
  await expect(card(page, "One thing to try")).toContainText("needs a few days of data");
});

test("connected: every screen shows the stored readings", async ({ page }) => {
  test.setTimeout(120_000);
  home.copy(brand.key);
  expect((await home.run("connect", "garmin", "--again", "--days", "30")).code).toBe(0);
  await look(page, "real");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url("/today"));
  await expect(page.getByText(/^Updated \d/)).toBeVisible();
  const t = truth(TODAY);
  await expect(card(page, "HRV")).toContainText(String(t.hrv));
  await expect(card(page, "Resting HR")).toContainText(String(t.rhr));
  // The averages on screen, worked out again here from what the stand-in Garmin sent.
  const days = dateRange(addDays(TODAY, -90), TODAY).map((d) => truth(d)).filter((d) => !d.noWatch);
  await page.goto(url("/trends?range=3m"));
  await expect(card(page, "HRV").locator(".num")).toHaveText(String(Math.round(days.reduce((a, d) => a + d.hrv, 0) / days.length)));
  await page.goto(url("/sources"));
  await expect(card(page, "Connections")).toContainText("Working");
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
});

test("a key close to its end is warned about 14 days before", async ({ page }) => {
  const db = new DatabaseSync(home.file("dayline.sqlite"));
  db.prepare("UPDATE source SET key_expiry = ?").run(addDays(TODAY, 14));
  db.close();
  await page.goto(url("/sources"));
  await expect(card(page, "Connections")).toContainText("The key expires in 14 days");
});

test("a broken key keeps the data and can be fixed from the screen", async ({ page }) => {
  brand.mood = "key";
  await page.goto(url("/sources"));
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByText("Something needs attention")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("1 source needs a look.");
  await expect(card(page, "Connections")).toContainText("did not accept");
  await page.screenshot({ path: "screenshots/real-desktop-reconnect.png", fullPage: true });
  await page.goto(url("/today"));
  await expect(card(page, "HRV")).toContainText(String(truth(TODAY).hrv));

  await page.goto(url("/sources"));
  home.copy("");
  await page.getByRole("button", { name: "Use copied key" }).click();
  await expect(page.getByText("clipboard does not hold the key")).toBeVisible({ timeout: 20_000 });

  brand.mood = "fine";
  home.copy(brand.key);
  await page.getByLabel("How long the key lasts").selectOption("90");
  await page.getByRole("button", { name: "Use copied key" }).click();
  await expect(page.getByText("Connected.", { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("All connected.");
  expect(home.clipboard().trim()).toBe("");
});

test("old readings are called old", async ({ page }) => {
  const db = new DatabaseSync(home.file("dayline.sqlite"));
  db.prepare("UPDATE source SET newest_reading = ?").run(`${addDays(TODAY, -4)}T07:00:00-05:00`);
  db.close();
  await page.goto(url("/today"));
  await expect(page.getByText("Old data: newest reading is 4 days old")).toBeVisible();
});

test("settings are saved and used", async ({ page }) => {
  await page.goto(url("/sources"));
  await page.getByLabel("Distance").selectOption("mi");
  await page.getByLabel("Sleep goal, hours").fill("7.5");
  await page.getByLabel("Training for").fill("Spring marathon");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByLabel("Sleep goal, hours")).toHaveValue("7.5");
  await expect(page.getByText("Spring marathon")).toBeVisible();
  await page.goto(url("/routes"));
  await expect(card(page, "Splits")).toContainText("Per mi");
});

test("connect your own calendar from the screen, see it, and remove it", async ({ page }) => {
  const day = TODAY.replaceAll("-", "");
  const feed = createServer((_, res) => void res.end(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTART:${day}T230000\r\nDTEND:${day}T233000\r\nSUMMARY:Call with Priya\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`));
  await new Promise<void>((done) => feed.listen(0, "127.0.0.1", done));
  const link = `http://127.0.0.1:${(feed.address() as { port: number }).port}/private.ics`;
  await page.goto(url("/sources"));
  const mine = card(page, "Your calendar");
  home.copy("hello there");
  await mine.getByRole("button", { name: "Use copied link" }).click();
  await expect(mine).toContainText("clipboard does not hold a calendar link", { timeout: 20_000 });
  home.copy(link);
  await mine.getByLabel("A name for the calendar").fill("Work");
  await mine.getByRole("button", { name: "Use copied link" }).click();
  await expect(mine.getByRole("heading", { name: "Work" })).toBeVisible({ timeout: 20_000 });
  expect(home.clipboard().trim()).toBe("");
  expect(await page.content()).not.toContain("private.ics");
  await page.goto(url("/calendar"));
  await expect(page.getByRole("region", { name: "Your calendar" })).toContainText("Call with Priya11:00 PM to 11:30 PM");
  await page.goto(url("/sources"));
  await mine.getByRole("button", { name: "Remove Work" }).click();
  await expect(mine.getByRole("heading", { name: "Work" })).toHaveCount(0);
  await page.goto(url("/calendar"));
  await expect(page.locator("body")).not.toContainText("Call with Priya");
  feed.close();
});
