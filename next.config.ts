import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
// Only force HTTPS upgrades on real HTTPS hosts (Vercel, or set FORCE_HTTPS_UPGRADE=1),
// so `npm run start` on http://localhost keeps working.
const upgradeHttps = !isDev && Boolean(process.env.VERCEL || process.env.FORCE_HTTPS_UPGRADE);

// Content Security Policy (no-nonce variant from the official Next.js guide:
// https://nextjs.org/docs/app/guides/content-security-policy).
// connect-src allows Cloudflare's public speed-test edge (test traffic + server name lookup).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "connect-src 'self' https://speed.cloudflare.com",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(upgradeHttps ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=(), interest-cohort=()",
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  // Don't generate AGENTS.md (AI-assistant notes) in the project on `next dev` / `next build`.
  agentRules: false,
  // React Compiler: automatic memoisation, so the live test (many updates a second) re-renders only what changed.
  reactCompiler: true,
  experimental: {
    // Inline the (small) stylesheet into the HTML: no render-blocking CSS request before first paint.
    inlineCss: true,
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // App icons rarely change: let browsers and CDNs keep them for a week.
      { source: "/pwa-icon/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }] },
      { source: "/weather-icons/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }] },
    ];
  },
};

export default nextConfig;
