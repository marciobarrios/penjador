import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3210);

/** Runs against a production build and the dev branch of the database: `bun run build` first. */
export default defineConfig({
  testDir: "e2e",
  globalTeardown: "./e2e/clean-up.ts",
  fullyParallel: true,
  workers: 4,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${port}`,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    // Sign-ins are limited per address and day, and each worker reads this file: give each its own.
    extraHTTPHeaders: { "x-real-ip": `e2e-${crypto.randomUUID().slice(0, 12)}` },
    trace: "retain-on-failure",
  },
  webServer: { command: `bun run start -p ${port}`, port, reuseExistingServer: true },
});
