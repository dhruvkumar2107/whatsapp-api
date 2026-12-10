import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-XSS-Protection", value: "1; mode=block" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Access-Control-Allow-Origin", value: process.env.NEXT_PUBLIC_APP_URL || "*" },
  { key: "Access-Control-Allow-Methods", value: "GET, POST, PUT, DELETE, OPTIONS" },
  { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization, X-Webhook-Signature" },
];

const nextConfig: NextConfig = {
  env: {
    // Inbox server push needs a long-running server, so it is off on Vercel.
    NEXT_PUBLIC_INBOX_SSE: process.env.VERCEL ? "off" : "on",
  },
  headers() {
    return securityHeaders.map((h) => ({
      source: "/(.*)",
      headers: [{ key: h.key, value: h.value }],
    }));
  },
};

export default nextConfig;
