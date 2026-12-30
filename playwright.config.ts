import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const port = 3417;
const home = (process.env.DAYLINE_TEST_HOME ??= mkdtempSync(join(tmpdir(), "dayline-test-")));

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  workers: 4,
  use: { baseURL: `http://127.0.0.1:${port}` },
  webServer: {
    command: `npm run build && npm run start -- --port ${port}`,
    url: `http://127.0.0.1:${port}/today`,
    timeout: 180_000,
    // A throwaway home, so tests never see or touch your own data.
    env: { DAYLINE_DEMO: "1", DAYLINE_HOME: home },
  },
  projects: [
    { name: "desktop", testIgnore: /\.changes\./, use: { viewport: { width: 1440, height: 900 } } },
    { name: "phone", testIgnore: /\.changes\./, use: { viewport: { width: 390, height: 844 } } },
    // Tests that change the shared sample data run last, one after another.
    { name: "changes", testMatch: /\.changes\./, dependencies: ["desktop", "phone"], fullyParallel: false, workers: 1, use: { viewport: { width: 1440, height: 900 } } },
  ],
});
