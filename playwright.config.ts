import { defineConfig, devices } from "@playwright/test";

const port = 3210;

/** Runs against a production build and the dev branch of the database: `bun run build` first. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${port}`,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    trace: "retain-on-failure",
  },
  webServer: { command: `bun run start -p ${port}`, port, reuseExistingServer: true },
});
