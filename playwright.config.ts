import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3210);

const onCi = process.env.CI === "true" || process.env.CI === "1";

/** Runs against a production build and the database in `.env.local`: `bun run build` first. */
export default defineConfig({
  testDir: "e2e",
  globalTeardown: "./e2e/clean-up.ts",
  fullyParallel: true,
  workers: 4,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  forbidOnly: onCi,
  retries: onCi ? 1 : 0,
  // HTML is for the nightly workflow artifact. Traces stay off in CI: this repository is public.
  reporter: onCi ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${port}`,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    // Sign-ins are limited per address and day, and each worker reads this file: give each its own.
    extraHTTPHeaders: { "x-real-ip": `e2e-${crypto.randomUUID().slice(0, 12)}` },
    trace: onCi ? "off" : "retain-on-failure",
    screenshot: "off",
    video: "off",
  },
  webServer: { command: `bun run start -p ${port}`, port, reuseExistingServer: true },
});
