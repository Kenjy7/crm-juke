import "server-only";
import { createHmac } from "node:crypto";
import { env } from "@/env";
import { secretsEqual } from "@/lib/crypto";

// Inbound mail is routed by a "+tag" on the receiving address:
//   inbox+ws_<workspaceId>_<signature>@your-inbound-domain
// Anyone can pick the address they send to, so the tag is signed: without
// the signature an outsider can't drop mail into an arbitrary workspace.
// Lowercase-only, since mail systems may lowercase the local part.

const SIG_LENGTH = 16;

function sign(workspaceId: string): string | null {
  if (!env.EMAIL_INBOUND_SECRET) return null;
  return createHmac("sha256", `inbound-routing:${env.EMAIL_INBOUND_SECRET}`)
    .update(workspaceId.toLowerCase())
    .digest("hex")
    .slice(0, SIG_LENGTH);
}

export function inboundTagFor(workspaceId: string): string | null {
  const sig = sign(workspaceId);
  return sig ? `ws_${workspaceId.toLowerCase()}_${sig}` : null;
}

/** Returns the workspace id for a valid signed tag, otherwise null. */
export function verifyInboundTag(tag: string): string | null {
  const m = /^ws_([0-9a-f-]{36})_([0-9a-f]+)$/.exec(tag.toLowerCase());
  if (!m) return null;
  const expected = sign(m[1]!);
  return expected && secretsEqual(m[2], expected) ? m[1]! : null;
}
