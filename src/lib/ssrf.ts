import "server-only";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

// Server-side fetches to user-supplied URLs (ICS feeds, outgoing webhooks)
// must never reach loopback, the private network or cloud metadata
// endpoints. Every hop is resolved and checked; redirects are followed by
// hand so each target is re-validated.

// Separate lists: Node's BlockList matches IPv4 addresses against
// IPv4-mapped IPv6 rules, so a shared list would block every IPv4 host.
const blockedV4 = new BlockList();
const blockedV6 = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local + cloud metadata
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved
] as const) {
  blockedV4.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96], // NAT64
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["ff00::", 8], // multicast
] as const) {
  blockedV6.addSubnet(net, prefix, "ipv6");
}

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeUrlError";
  }
}

function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return blockedV4.check(address, "ipv4");
  if (family === 6) {
    // IPv4-mapped (::ffff:a.b.c.d or ::ffff:7f00:1): judge the IPv4 part.
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return blockedV4.check(mapped[1]!, "ipv4");
    const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(address);
    if (hex) {
      const hi = parseInt(hex[1]!, 16);
      const lo = parseInt(hex[2]!, 16);
      const v4 = `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
      return blockedV4.check(v4, "ipv4");
    }
    return blockedV6.check(address, "ipv6");
  }
  return true;
}

/** Throws UnsafeUrlError unless the URL is http(s) on a public address. */
export async function assertPublicUrl(
  raw: string,
  { httpsOnly = false }: { httpsOnly?: boolean } = {},
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError("Invalid URL");
  }
  const allowed = httpsOnly ? ["https:"] : ["https:", "http:"];
  if (!allowed.includes(url.protocol)) {
    throw new UnsafeUrlError(
      httpsOnly ? "URL must use https://" : "URL must use http(s)://",
    );
  }
  if (url.username || url.password) {
    throw new UnsafeUrlError("URLs with credentials are not allowed");
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new UnsafeUrlError("Only the standard ports 80 and 443 are allowed");
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) {
    throw new UnsafeUrlError("This host is not allowed");
  }

  let addresses: { address: string }[];
  try {
    addresses = isIP(host)
      ? [{ address: host }]
      : await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new UnsafeUrlError("Host could not be resolved");
  }
  if (addresses.length === 0 || addresses.some((a) => isBlockedAddress(a.address))) {
    throw new UnsafeUrlError("This host is not allowed");
  }
  return url;
}

export type SafeFetchOptions = {
  httpsOnly?: boolean;
  maxRedirects?: number;
  /** Response body cap; the read is aborted beyond this. */
  maxBytes?: number;
  timeoutMs?: number;
};

/**
 * fetch() for user-supplied URLs. Returns the status and body text (capped).
 * Throws UnsafeUrlError for blocked targets.
 */
export async function safeFetch(
  raw: string,
  init: RequestInit,
  {
    httpsOnly = false,
    maxRedirects = 3,
    maxBytes = 5 * 1024 * 1024,
    timeoutMs = 10_000,
  }: SafeFetchOptions = {},
): Promise<{ status: number; ok: boolean; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let current = raw;
    for (let hop = 0; ; hop++) {
      const url = await assertPublicUrl(current, { httpsOnly });
      const res = await fetch(url, {
        ...init,
        redirect: "manual",
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        if (hop >= maxRedirects) throw new UnsafeUrlError("Too many redirects");
        current = new URL(res.headers.get("location")!, url).toString();
        await res.body?.cancel();
        continue;
      }

      const declared = Number(res.headers.get("content-length") ?? 0);
      if (declared > maxBytes) {
        await res.body?.cancel();
        throw new UnsafeUrlError("Response too large");
      }

      const chunks: Uint8Array[] = [];
      let total = 0;
      if (res.body) {
        const reader = res.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel();
            throw new UnsafeUrlError("Response too large");
          }
          chunks.push(value);
        }
      }
      const text = new TextDecoder().decode(Buffer.concat(chunks));
      return { status: res.status, ok: res.ok, text };
    }
  } finally {
    clearTimeout(timer);
  }
}
