import type { VercelConfig } from "@vercel/config/v1";

export const config: VercelConfig = {
  framework: "nextjs",
  // Vercel ships an older Bun that cannot read this lockfile.
  installCommand: "npx --yes bun@1.5.0 install --frozen-lockfile",
  buildCommand: "bun run build",
  // Frankfurt, next to the database.
  regions: ["fra1"],
  // Hobby allows 100 deployments a day for the whole account, and a branch can get a push every few minutes.
  // For a Preview of a branch, run `vercel deploy` from it.
  git: { deploymentEnabled: { "**": false, main: true } },
};
