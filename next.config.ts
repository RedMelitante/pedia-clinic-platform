import type { NextConfig } from "next";

// Every page is per-user and behind sign-in, so nothing is prerendered or
// cached across users.
const nextConfig: NextConfig = {
  // Signed-off clinical reference files are read at run time (lib/clinical/reference.ts).
  outputFileTracingIncludes: { "/**": ["./reference-data/**"] },
  // Attachments (up to 10 MB) are uploaded through a server action.
  experimental: {
    serverActions: { bodySizeLimit: "12mb" },
    proxyClientMaxBodySize: "12mb",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
