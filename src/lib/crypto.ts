import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { env } from "@/env";

// AES-256-GCM for secrets we must store but never show (OAuth tokens).
// MAIL_TOKEN_KEY is 32 random bytes, base64 — `openssl rand -base64 32`.
// Output format: base64(iv).base64(tag).base64(ciphertext)

function getKey(): Buffer {
  if (!env.MAIL_TOKEN_KEY) {
    throw new Error("MAIL_TOKEN_KEY is not set");
  }
  const key = Buffer.from(env.MAIL_TOKEN_KEY, "base64");
  if (key.length !== 32) {
    throw new Error("MAIL_TOKEN_KEY must be 32 bytes, base64-encoded");
  }
  return key;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, data].map((b) => b.toString("base64")).join(".");
}

export function decryptSecret(payload: string): string {
  const [iv, tag, data] = payload.split(".").map((p) => Buffer.from(p, "base64"));
  if (!iv || !tag || !data) throw new Error("Malformed encrypted secret");
  const decipher = createDecipheriv("aes-256-gcm", getKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString(
    "utf8",
  );
}

/** Constant-time string comparison for shared secrets and bearer tokens. */
export function secretsEqual(
  provided: string | null | undefined,
  expected: string,
): boolean {
  if (!provided) return false;
  // Hash first so both buffers have equal length regardless of input.
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
