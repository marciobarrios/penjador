import type { VercelConfig } from "@vercel/config/v1";

export const config: VercelConfig = {
  framework: "nextjs",
  installCommand: "bun install --frozen-lockfile",
  buildCommand: "bun run build",
  // Frankfurt, next to the database.
  regions: ["fra1"],
};
