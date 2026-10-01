import { withSentryConfig } from "@sentry/nextjs";
import type { NextConfig } from "next";

// Baseline security headers. The CSP deliberately leaves script-src open
// (Next.js inlines bootstrap scripts); it locks down framing, plugins,
// <base> hijacking and cross-origin form posts.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Share links (/q, /i, /portal, /u) carry their token in the path — only
  // send the origin to other sites.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
];

const noFraming = [
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value:
      "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Everything except hosted lead forms (meant to be embedded via
      // <iframe>) refuses to be framed — blocks clickjacking of quote
      // acceptance and the app itself.
      { source: "/((?!f/).*)", headers: noFraming },
      {
        source: "/f/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "base-uri 'self'; object-src 'none'; form-action 'self'",
          },
        ],
      },
    ];
  },
  // node-ical pulls in @js-temporal/polyfill via rrule-temporal, which uses
  // BigInt at module-eval time. Turbopack's SSR bundler chokes on it. Letting
  // Next require() these at runtime sidesteps the polyfill issue entirely.
  serverExternalPackages: [
    "node-ical",
    "rrule-temporal",
    "@js-temporal/polyfill",
  ],
};

// Sentry's wrapper handles source-map upload at build time and tunnels
// browser events through `/monitoring` to dodge ad-blockers. Source-map
// upload requires SENTRY_AUTH_TOKEN; without it the build still works
// but stack traces stay minified.
export default withSentryConfig(nextConfig, {
  silent: !process.env.CI,
  org: process.env.SENTRY_ORG ?? "juke-crm",
  project: process.env.SENTRY_PROJECT ?? "juke-crm",
  authToken: process.env.SENTRY_AUTH_TOKEN,

  // Tunnels browser SDK requests through this route, defeating most
  // ad-blockers that would otherwise drop the events.
  tunnelRoute: "/monitoring",

  widenClientFileUpload: true,

  // Webpack-only options (ignored under Turbopack, the Next 16 default).
  // Strip Sentry's debug logging from the bundle; no Vercel cron monitors
  // since we host on Netlify.
  webpack: {
    treeshake: { removeDebugLogging: true },
    automaticVercelMonitors: false,
  },
});
