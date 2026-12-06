import type { NextConfig } from "next";
import { BASE_PATH } from "./src/lib/base-path";

// Post Pilot is almost entirely per-user, request-time UI, so we run without
// Cache Components / partial prefetching (see DECISIONS.md).
const nextConfig: NextConfig = {
  basePath: BASE_PATH,
  poweredByHeader: false,
  // The app is served through a rewrite on rupantorsoft.com, so the browser's
  // Origin differs from the vercel.app host Next.js sees. Without this,
  // Server Actions (forms such as "connect selected Pages") are rejected.
  experimental: {
    serverActions: {
      allowedOrigins: ["rupantorsoft.com", "www.rupantorsoft.com"],
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co" },
      { protocol: "https", hostname: "*.fbcdn.net" },
      { protocol: "https", hostname: "platform-lookaside.fbsbx.com" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
