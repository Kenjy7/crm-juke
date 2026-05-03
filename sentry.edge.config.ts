// Loaded by `instrumentation.ts` when Next runs a route on the edge
// runtime (e.g. proxy.ts, edge route handlers). Same opt-in pattern as
// the server config.
import * as Sentry from "@sentry/nextjs";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    tracesSampleRate: 0.1,
    release:
      process.env.VERCEL_GIT_COMMIT_SHA ??
      process.env.COMMIT_REF ??
      undefined,
    environment: process.env.NODE_ENV,
    sendDefaultPii: false,
  });
}
