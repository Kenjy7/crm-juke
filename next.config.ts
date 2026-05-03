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

  // Skip source-map upload entirely when no auth token is set (e.g.
  // local dev), instead of failing the build.
  disableLogger: true,
  widenClientFileUpload: true,

  // Don't run the Sentry build hooks in `next dev` — they slow the
  // hot-reload loop without producing anything useful.
  automaticVercelMonitors: false,
});
