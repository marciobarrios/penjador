import { expect, test } from "bun:test";
import { CI_BRANCH, CI_COMPUTE, assertCiTarget } from "../../scripts/assert-ci-target.ts";

const ci = {
  DATABASE_URL: `postgresql://ci:secret@${CI_COMPUTE}-pooler.c-9.eu-central-1.aws.neon.tech/neondb`,
  NEON_AUTH_BASE_URL: `https://${CI_COMPUTE}.neonauth.c-9.eu-central-1.aws.neon.tech/neondb/auth`,
  NEON_AUTH_COOKIE_SECRET: "x".repeat(32),
  STORAGE_ENDPOINT: `https://${CI_BRANCH}.storage.c-9.eu-central-1.aws.neon.tech`,
  STORAGE_KEY_ID: "key",
  STORAGE_SECRET: "secret",
};

test("accepts the persistent ci branch", () => {
  expect(() => assertCiTarget(ci)).not.toThrow();
});

test("refuses production, development and a missing secret", () => {
  expect(() =>
    assertCiTarget({
      ...ci,
      DATABASE_URL: "postgresql://u:p@ep-snowy-credit-bgom4ne7-pooler.c-9.eu-central-1.aws.neon.tech/neondb",
    }),
  ).toThrow(/production or development/);
  expect(() =>
    assertCiTarget({
      ...ci,
      STORAGE_ENDPOINT: "https://br-soft-lake-bggpq8iv.storage.c-9.eu-central-1.aws.neon.tech",
    }),
  ).toThrow(/production or development/);
  expect(() => assertCiTarget({ ...ci, NEON_AUTH_COOKIE_SECRET: "" })).toThrow(/NEON_AUTH_COOKIE_SECRET/);
});
