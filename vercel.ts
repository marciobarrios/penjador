import type { VercelConfig } from "@vercel/config/v1";

export const config: VercelConfig = {
  framework: "nextjs",
  // Vercel ships an older Bun that cannot read this lockfile.
  installCommand: "npx --yes bun@1.5.0 install --frozen-lockfile",
  buildCommand: "bun run build",
  // Frankfurt, next to the database.
  regions: ["fra1"],
};
