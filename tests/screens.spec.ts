import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { tile } from "./tile";

const screens = ["today", "check-in", "sleep", "body", "training", "plan", "routes", "trends", "review", "calendar", "sources"];

for (const name of screens) {
  test(`${name}: clean console, nothing off this computer, no sideways scroll`, async ({ page }, info) => {
    const problems: string[] = [];
    page.on("console", (m) => {
      // The test machine's software graphics driver, commenting on the screenshot itself.
      if (m.text().includes("GPU stall due to ReadPixels")) return;
      if (m.type() === "error" || m.type() === "warning") problems.push(m.text());
    });
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (url.protocol.startsWith("http") && url.hostname !== "127.0.0.1" && !(url.hostname === "tile.openstreetmap.org" && ["routes", "calendar"].includes(name))) problems.push(`outside request: ${r.url()}`);
    });

    await page.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/png", body: tile }));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/${name}`);
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('nav a[aria-current="page"]')).toHaveAttribute("href", `/${name}`);

    const clipped = await page.evaluate(() => {
      // Text kept for screen readers only is one pixel wide on purpose.
      const hidden = (el: Element | null): boolean => !!el && (el.clientWidth === 1 || hidden(el.parentElement));
      const wide = document.body.scrollWidth > innerWidth ? ["page"] : [];
      const cut = [...document.querySelectorAll<HTMLElement>("h1,h2,p,a,button,span")]
        .filter((el) => !hidden(el) && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline")
        .map((el) => el.innerText);
      return wide.concat(cut);
    });
    expect(clipped).toEqual([]);

    await page.screenshot({ path: `screenshots/${info.project.name}-${name}.png`, fullPage: true });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test("keyboard reaches every screen and the showcase button", async ({ page }) => {
  await page.goto("/today");
  for (const name of screens) {
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toHaveAttribute("href", `/${name}`);
  }
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Showcase view" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Back to flat" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Showcase view" })).toBeFocused();
});

test("tablet width: cards fill their rows", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto("/today");
  const top = (name: string) =>
    page.getByRole("region", { name, exact: true }).evaluate((el) => el.getBoundingClientRect().top);
  expect(await top("HRV")).toBe(await top("Readiness"));
});

for (const name of screens)
  test(`${name}: every control is at least 44 px tall`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/${name}`);
  // A tick box is as tall as the label around it, since that is what you press.
  // The map credit is a line of text with links in it, set by the map library.
  const controls = page.locator("a:not(.maplibregl-ctrl a), button:not(.maplibregl-ctrl button), select, input:not([type=hidden])");
  for (const box of await controls.evaluateAll((els) => els.map((el) => (el.matches("[type=checkbox]") ? el.closest("label")! : el).getBoundingClientRect().height))) {
    expect(box).toBeGreaterThanOrEqual(43.9);
  }
});
