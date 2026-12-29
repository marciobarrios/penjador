import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  // The components in src/components/ui come from the coss ui registry and stay as published.
  ignorePatterns: [
    ...(cloudflare.ignorePatterns ?? []),
    "src/components/ui/**",
    "src/hooks/use-media-query.ts",
    ".next*/**",
  ],
  jsPlugins: ["@shadcn/lint"],
  rules: {
    // The shared config passes this rule an option that Bun does not accept.
    "@typescript-eslint/await-thenable": "error",
    // Files, dates and errors are told apart by class at the edges of the app.
    "@nkzw/no-instanceof": "off",
    // Lists here are short; two named passes read better than one clever one.
    "quality/no-array-filter-map": "off",
    // Server logs are where failures get diagnosed.
    "no-console": ["error", { allow: ["error"] }],
    "shadcn/no-arbitrary-values": "error",
    "shadcn/no-restyle": [
      "error",
      {
        allow: ["layout"],
        contracts: [
          // Containers: the page decides the spacing and text of what it puts inside.
          {
            pattern: "^(Form|DialogPanel|SheetPanel|SheetTitle|Table.*|Label|SidebarHeader|NumberFieldInput)$",
            allow: ["layout", "spacing", "typography"],
          },
        ],
      },
    ],
  },
  overrides: [
    {
      files: ["**/*.tsx"],
      rules: {
        "typescript/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
      },
    },
    { files: ["scripts/**", "studio/**"], rules: { "no-console": "off" } },
  ],
});
