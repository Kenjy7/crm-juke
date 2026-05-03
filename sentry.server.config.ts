// Loaded by `instrumentation.ts` on the Node runtime. The DSN is opt-in:
// when it's not set we skip init entirely so dev without a Sentry account
// runs as if the SDK weren't installed at all.
import * as Sentry from "@sentry/nextjs";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    // Stay safely under Sentry's free 5k events / month tier. Errors are
    // sampled at 100%, performance traces at 10% — that's the cheap mix.
    tracesSampleRate: 0.1,
    // Release tag — Vercel injects VERCEL_GIT_COMMIT_SHA, Netlify injects
    // COMMIT_REF. Use whichever is set; falls back to undefined locally.
    release:
      process.env.VERCEL_GIT_COMMIT_SHA ??
      process.env.COMMIT_REF ??
      undefined,
    environment: process.env.NODE_ENV,
    // Strip request bodies from breadcrumbs to avoid sending PII upstream.
    sendDefaultPii: false,
  });
}
