import { withSentryConfig } from "@sentry/nextjs";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
