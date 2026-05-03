// Browser-side Sentry init. Next.js's App Router auto-loads this on the
// client. Same opt-in pattern: no DSN = no SDK overhead.
import * as Sentry from "@sentry/nextjs";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    // Browser sample rates are intentionally lower than server — every
    // page load can fire many Sentry beacons, free tier eats them fast.
    tracesSampleRate: 0.05,
    // Replays are useful for reproducing UI bugs but cost most events;
    // capture only when something actually breaks.
    replaysOnErrorSampleRate: 1.0,
    replaysSessionSampleRate: 0,
    integrations: [
      Sentry.replayIntegration({
        maskAllText: true,
        blockAllMedia: true,
      }),
    ],
    release:
      process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? undefined,
    environment: process.env.NODE_ENV,
    sendDefaultPii: false,
  });
}

// Required export for Next.js App Router — captures router transitions
// for better breadcrumb context on errors.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
