import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// Les tests de bout en bout tournent à côté du serveur de développement, sur leur propre base.
const e2e = process.env.E2E === "1";

const nextConfig: NextConfig = {
  ...(e2e && { distDir: ".next-e2e" }),
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;

initOpenNextCloudflareForDev(
  e2e ? { configPath: "tests/e2e/wrangler.jsonc", persist: { path: ".wrangler/e2e/v3" } } : undefined,
);
