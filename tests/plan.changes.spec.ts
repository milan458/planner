import { createServer, type Server } from "node:http";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const healthy = async (page: Page) => {
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
};
test.use({ contextOptions: { reducedMotion: "reduce" } });

let server: Server;
let asked = "";
test.beforeAll(async () => {
  server = createServer(async (req, res) => {
    if (req.url === "/v1/models") return res.end(JSON.stringify({ data: [{ id: "pretend" }] }));
    let body = "";
    for await (const chunk of req) body += String(chunk);
    asked = (JSON.parse(body) as { messages: { content: string }[] }).messages[1]!.content;
    const none = { id: null, date: null, type: null, title: null, note: null, km: null, minutes: null, exercises: null };
    const answer = asked.includes("ready set to true")
      ? { ready: true }
      : asked.includes("What they wrote:")
      ? asked.includes("sleep?")
        ? { reply: "", add: [], move: [], find: [{ metric: "sleep", calc: "average", from: "2026-12-30", to: "2026-12-30" }], open: "sleep" }
        : { reply: "", add: [{ title: "Dinner with Sam", type: "event", date: "2027-01-01", time: "19:30", km: null, minutes: null }], move: [], find: [], open: null }
      : { reply: "I moved your first session and added a swim.", changes: [{ ...none, action: "move", id: "s1", date: "2027-01-06" }, { ...none, action: "add", date: "2027-01-09", type: "swim", title: "Hotel pool", minutes: 30 }, { ...none, action: "add", date: "2027-01-16", type: "run", title: "Too far", km: 90 }] };
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }));
  });
  await new Promise<void>((done) => server.listen(Number(process.env.DAYLINE_TEST_PORT ?? 3417) + 500, "127.0.0.1", done));
});
test.afterAll(() => void server.close());

test("log a weight, see the BMI, and remove it", async ({ page }) => {
  await page.goto("/body");
  await page.getByLabel("Weight, kg").fill("80.2");
  await page.getByRole("button", { name: "Save weight" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("80.2 kg.");
  await expect(card(page, "BMI")).toContainText("25.3 Overweight");
  await page.getByText("Change", { exact: true }).click();
  await page.getByLabel("Height, cm").fill("190");
  await page.getByRole("button", { name: "Save height" }).click();
  await expect(card(page, "BMI")).toContainText("22.2 Healthy range");
  await page.getByLabel("Weight, kg").fill("3");
  await page.getByRole("button", { name: "Save weight" }).click();
  await expect(card(page, "Log your weight")).toContainText("Weight should be a number of kg.");
  await page.getByRole("button", { name: "Remove Dec 30" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("72.5 kg.");
});

test("build a plan, change it by hand and with an assistant, use it, log it, ease it and end it", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/plan");
  await page.getByRole("button", { name: "Build my plan" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("11 weeks, ready to check.");
  await healthy(page);
  const weeks = card(page, "Week by week");
  await weeks.getByRole("button", { name: "Remove Easy run, Jan 5" }).click();
  await expect(weeks).not.toContainText("Tue, Jan 5");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(weeks).toContainText("Tue, Jan 5");
  await weeks.locator("summary", { hasText: "Move Easy run, Jan 5" }).click();
  await weeks.getByLabel("New day for Easy run, Jan 5").fill("2027-01-09");
  await weeks.locator("details[open] details[open]").getByRole("button", { name: "Move here" }).click();
  await expect(weeks).toContainText("Sat, Jan 9");

  // Nothing is on the Calendar yet.
  await page.goto("/calendar?day=2027-01-08");
  await expect(card(page, "Friday, January 8")).not.toContainText("Full body B");

  await page.goto("/sources");
  await page.getByRole("button", { name: "Connect On this computer" }).click();
  await expect(card(page, "Assistant")).toContainText("Connected");
  await page.goto("/plan");
  await page.getByLabel("What to change").fill("I am travelling");
  await page.getByRole("button", { name: "Ask the assistant" }).click();
  const words = card(page, "Change it in your own words");
  await expect(words).toContainText("I moved your first session and added a swim.");
  await expect(words).toContainText("A run of 90 km is more than this plan allows.");
  await expect(weeks).toContainText("Hotel pool");
  expect(asked).toContain("I am travelling");
  expect(asked).not.toMatch(/hrv|sleep|resting|bpm/i);
  await healthy(page);

  await page.getByLabel(/you added by hand/).check();
  await page.getByRole("button", { name: "Use this plan" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Your plan is ready. It starts on January 4.");
  await expect(page.getByRole("complementary")).toContainText("The plan starts January 4.");
  await healthy(page);

  // Log a set from the plan, then move the session.
  await page.goto("/calendar?day=2027-01-08");
  const day = card(page, "Friday, January 8");
  await day.locator("summary", { hasText: "Overhead press" }).click();
  await day.getByLabel("kg of Overhead press").fill("40");
  await day.locator("details[open]").getByRole("button", { name: "Log" }).click();
  await expect(day.getByRole("button", { name: "Remove Overhead press" })).toBeVisible();
  await healthy(page);
  await day.locator("summary", { hasText: "Move Full body B" }).click();
  await day.getByLabel("New day for Full body B").fill("2027-01-07");
  await day.getByRole("button", { name: "Move here" }).click();
  await expect(day.getByRole("heading", { name: "Full body B" })).toHaveCount(0);
  await page.goto("/calendar?day=2027-01-07");
  await expect(card(page, "Thursday, January 7")).toContainText("Full body B");

  await page.goto("/plan");
  await page.getByRole("button", { name: "Change this plan" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Your changed plan.");
  await page.getByRole("button", { name: "Leave it as it was" }).click();
  await page.getByText("End this plan").click();
  await page.getByRole("button", { name: "End it now" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Make a plan.");
  await page.goto("/calendar?day=2027-01-07");
  await expect(card(page, "Thursday, January 7")).not.toContainText("Full body B");

  await page.goto("/sources");
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("button", { name: "Connect On this computer" })).toBeVisible();
});

test("the form explains what is missing and keeps what was typed", async ({ page }) => {
  await page.goto("/plan");
  await page.getByLabel("Race day").fill("2027-01-10");
  await page.getByRole("button", { name: "Build my plan" }).click();
  await expect(page.getByText("less than 4 weeks away")).toBeVisible();
  await expect(page.getByLabel("Race day")).toHaveValue("2027-01-10");
});

test("the box on Today adds an event, undoes it, and answers a question", async ({ page }) => {
  await page.goto("/today");
  await page.getByRole("link", { name: "Connect an assistant" }).click();
  await page.getByRole("button", { name: "Connect On this computer" }).click();
  await expect(card(page, "Assistant")).toContainText("Connected");
  await page.goto("/today");
  const box = card(page, "Ask or add");
  const ask = async (text: string) => {
    await box.getByLabel("Add an event or ask a question").fill(text);
    await box.getByRole("button", { name: "Ask" }).click();
  };
  await ask("dinner with Sam on Friday at 7:30");
  await expect(box).toContainText("Added Dinner with Sam, Friday, January 1 at 7:30 PM.");
  expect(asked).not.toMatch(/hrv: |bpm|7h 24/i);
  await healthy(page);
  await box.getByRole("link", { name: /Added Dinner/ }).click();
  await expect(card(page, "Friday, January 1")).toContainText("Dinner with Sam");
  await page.goto("/today");
  await ask("dinner with Sam on Friday at 7:30");
  await box.getByRole("button", { name: "Undo" }).click();
  await expect(box).toContainText("Undone.");
  await ask("how did I sleep?");
  await expect(box).toContainText("Sleep on Wednesday, December 30: 7h 24m.");
  await page.setViewportSize({ width: 390, height: 844 });
  await healthy(page);
  await page.goto("/calendar?day=2027-01-01");
  const day = card(page, "Friday, January 1");
  await expect(day.getByRole("button", { name: "Remove Dinner with Sam" })).toHaveCount(1);
  await day.getByRole("button", { name: "Remove Dinner with Sam" }).click();
  await expect(day).not.toContainText("Dinner with Sam");
  await page.goto("/sources");
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("button", { name: "Connect On this computer" })).toBeVisible();
});
