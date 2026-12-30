import { expect, test } from "@playwright/test";

const screens = ["today", "check-in", "training", "routes", "calendar", "sources"];

for (const name of screens) {
  test(`${name}: clean console, nothing off this computer, no sideways scroll`, async ({ page }, info) => {
    const problems: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning") problems.push(m.text());
    });
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (url.protocol.startsWith("http") && url.hostname !== "127.0.0.1") problems.push(`outside request: ${r.url()}`);
    });

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/${name}`);
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('nav a[aria-current="page"]')).toHaveAttribute("href", `/${name}`);

    const clipped = await page.evaluate(() => {
      const wide = document.body.scrollWidth > innerWidth ? ["page"] : [];
      const cut = [...document.querySelectorAll<HTMLElement>("h1,h2,p,a,button,span")]
        .filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline")
        .map((el) => el.innerText);
      return wide.concat(cut);
    });
    expect(clipped).toEqual([]);

    await page.screenshot({ path: `screenshots/${info.project.name}-${name}.png`, fullPage: true });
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
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(button).toHaveAttribute("aria-pressed", "false");
});

test("tablet width: cards fill their rows", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto("/today");
  const top = (name: string) =>
    page.getByRole("region", { name, exact: true }).evaluate((el) => el.getBoundingClientRect().top);
  expect(await top("HRV")).toBe(await top("Readiness"));
});

test("every control is at least 44 px tall", async ({ page }) => {
  await page.goto("/today");
  const controls = page.locator("a, button");
  for (const box of await controls.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) {
    expect(box).toBeGreaterThanOrEqual(44);
  }
});
