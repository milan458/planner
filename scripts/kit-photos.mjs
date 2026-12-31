// Takes the guide's pictures from a running Dayline that shows sample data:
//   node scripts/kit-photos.mjs http://127.0.0.1:4321
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const base = process.argv[2] ?? "http://127.0.0.1:4321";
const out = new URL("../kit/images/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const save = async (name, png, width) => sharp(png).resize({ width, withoutEnlargement: true }).webp({ quality: 82 }).toFile(`${out}${name}.webp`);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
const open = async (path) => {
  await page.goto(`${base}/${path}`);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(path === "routes" ? 2500 : 400);
};
for (const name of ["today", "sleep", "plan", "routes", "calendar", "review", "sources"]) {
  await open(name);
  await save(name, await page.screenshot(), 1600);
}
await open("sources");
for (const [name, label] of [["sources-garmin", "Garmin"], ["sources-calendar", "Your calendar"], ["sources-assistant", "Assistant"]]) {
  const card = page.getByRole("region", { name: label }).first();
  if (await card.count()) await save(name, await card.screenshot(), 1400);
  else console.log(`No card called ${label}.`);
}
await browser.close();
