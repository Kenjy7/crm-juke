// URL guards shared by client and server code. Anything user-controlled that
// ends up in a redirect or navigation must pass through one of these.

/** Returns the URL when it is an absolute http(s) URL, otherwise null. */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.toString();
    }
  } catch {
    // not an absolute URL
  }
  return null;
}

/**
 * Returns `next` when it is a same-origin path ("/dashboard"), otherwise the
 * fallback. Blocks "//evil.com", "/\evil.com", "@evil.com" and friends.
 */
export function safeRedirectPath(
  next: string | null | undefined,
  fallback: string,
): string {
  if (!next || !next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  return next;
}
