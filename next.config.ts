import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  // Lets several builds of the same checkout live side by side.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  reactCompiler: true,
  typedRoutes: false,
  poweredByHeader: false,
  serverExternalPackages: ["onnxruntime-node", "sharp"],
  // The cutout route loads the background models from disk, and only runs on Linux.
  outputFileTracingIncludes: {
    "/api/cutout": ["./models/*.onnx", "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/**"],
  },
  outputFileTracingExcludes: {
    "/api/cutout": [
      "./node_modules/onnxruntime-node/bin/napi-v6/{darwin,win32}/**",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/arm64/**",
    ],
  },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async rewrites() {
    return [
      { source: "/@:username", destination: "/u/:username" },
      { source: "/@:username/:page(followers|following)", destination: "/u/:username/:page" },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "x-content-type-options", value: "nosniff" },
          { key: "referrer-policy", value: "strict-origin-when-cross-origin" },
          { key: "x-frame-options", value: "DENY" },
          { key: "permissions-policy", value: "geolocation=(), microphone=()" },
        ],
      },
    ];
  },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
