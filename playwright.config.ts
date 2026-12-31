import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const port = Number(process.env.DAYLINE_TEST_PORT ?? 3417);
const home = (process.env.DAYLINE_TEST_HOME ??= mkdtempSync(join(tmpdir(), "dayline-test-")));

export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  workers: 4,
  use: { baseURL: `http://127.0.0.1:${port}` },
  webServer: {
    // DAYLINE_BUILT skips the build when one is already there, so parts of the suite can run side by side.
    command: `${process.env.DAYLINE_BUILT ? "" : "npm run build && "}npm run start -- --port ${port}`,
    url: `http://127.0.0.1:${port}/today`,
    timeout: 180_000,
    // A throwaway home, so tests never see or touch your own data.
    // The plan tests stand in for a model on this computer, on a port of their own.
    env: { DAYLINE_DEMO: "1", DAYLINE_HOME: home, DAYLINE_LOCAL_AI: `http://127.0.0.1:${port + 500}/v1` },
  },
  projects: [
    { name: "desktop", testIgnore: /\.changes\./, use: { viewport: { width: 1440, height: 900 } } },
    { name: "phone", testIgnore: /\.changes\./, use: { viewport: { width: 390, height: 844 } } },
    // Tests that change the shared sample data run last, one after another.
    { name: "changes", testMatch: /\.changes\./, dependencies: ["desktop", "phone"], fullyParallel: false, workers: 1, use: { viewport: { width: 1440, height: 900 } } },
  ],
});
