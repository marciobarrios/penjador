/**
 * Fails unless DATABASE_URL, NEON_AUTH_BASE_URL and STORAGE_ENDPOINT point only at
 * the persistent Neon branch `ci`. Production and development must never match.
 *
 * Run: bun --env-file=.env.local scripts/assert-ci-target.ts
 */

/** Compute endpoint of the Neon branch `ci` (`br-winter-frog-bgkobiqn`). */
export const CI_COMPUTE = "ep-round-forest-bgz369cx";
/** Branch id of `ci`, used by its object-storage host. */
export const CI_BRANCH = "br-winter-frog-bgkobiqn";

const FORBIDDEN = [
  "ep-snowy-credit-bgom4ne7",
  "br-wandering-silence-bg0ezc35",
  "ep-sweet-sound-bg3xret5",
  "br-soft-lake-bggpq8iv",
] as const;

const REQUIRED = [
  "DATABASE_URL",
  "NEON_AUTH_BASE_URL",
  "NEON_AUTH_COOKIE_SECRET",
  "STORAGE_ENDPOINT",
  "STORAGE_KEY_ID",
  "STORAGE_SECRET",
] as const;

function required(env: NodeJS.Dict<string>, name: (typeof REQUIRED)[number]): string {
  const value = env[name];
  if (value === undefined || value === "") {
    throw new Error(`${name} is not set`);
  }
  return value;
}

function hostnameOf(name: string, value: string): string {
  try {
    return new URL(value).hostname;
  } catch {
    throw new Error(`${name} is not a URL`);
  }
}

function rejectForbidden(name: string, value: string): void {
  for (const marker of FORBIDDEN) {
    if (value.includes(marker)) {
      throw new Error(`${name} points at production or development`);
    }
  }
}

function requireMarker(name: string, value: string, marker: string): void {
  if (!value.includes(marker)) {
    throw new Error(`${name} does not point at the ci branch`);
  }
}

/** Throws when the environment is missing a secret or is not exclusively the `ci` branch. */
export function assertCiTarget(env: NodeJS.Dict<string> = process.env): void {
  for (const name of REQUIRED) {
    required(env, name);
  }

  const database = required(env, "DATABASE_URL");
  const auth = required(env, "NEON_AUTH_BASE_URL");
  const storage = required(env, "STORAGE_ENDPOINT");

  const databaseHost = hostnameOf("DATABASE_URL", database);
  const authHost = hostnameOf("NEON_AUTH_BASE_URL", auth);
  const storageHost = hostnameOf("STORAGE_ENDPOINT", storage);

  rejectForbidden("DATABASE_URL", database);
  rejectForbidden("NEON_AUTH_BASE_URL", auth);
  rejectForbidden("STORAGE_ENDPOINT", storage);

  requireMarker("DATABASE_URL", databaseHost, CI_COMPUTE);
  requireMarker("NEON_AUTH_BASE_URL", authHost, CI_COMPUTE);
  requireMarker("STORAGE_ENDPOINT", storageHost, CI_BRANCH);
}

if (import.meta.main) {
  try {
    assertCiTarget();
    console.log("Connection targets the ci branch");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "CI target check failed");
    process.exit(1);
  }
}
