// Next.js App Router calls register() once per runtime (Node + edge) at
// boot. We dynamically import the right Sentry init for the runtime so
// edge bundles don't pull in the Node-only modules.
//
// Uses `process.env.NEXT_RUNTIME` which Next sets to "nodejs" or "edge".

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

// Forwards request errors from the React server tree to Sentry. Without
// this hook, server errors that bubble to error.tsx won't appear in the
// Sentry inbox.
export { captureRequestError as onRequestError } from "@sentry/nextjs";
