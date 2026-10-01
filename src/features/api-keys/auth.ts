import "server-only";
import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { apiKeys, workspaceMembers } from "@/lib/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";

export type ApiKeyContext = {
  workspaceId: string;
  keyId: string;
  scope: "read" | "write";
};

export function hashKey(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export function generateKey(): { raw: string; prefix: string; hash: string } {
  const raw = `crm_${crypto.randomBytes(32).toString("base64url")}`;
  const prefix = raw.slice(0, 12);
  return { raw, prefix, hash: hashKey(raw) };
}

// Authenticates an inbound API request via the Authorization header.
// Updates last_used_at on hit. Returns null if the key is missing,
// malformed, revoked, or doesn't match a stored hash.
export async function authenticateApiKey(
  req: Request,
): Promise<ApiKeyContext | null> {
  const auth = req.headers.get("authorization");
  if (!auth) return null;
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  if (!m) return null;

  const token = m[1]!.trim();
  if (!token.startsWith("crm_")) return null;

  const [row] = await db
    .select({
      id: apiKeys.id,
      workspaceId: apiKeys.workspaceId,
      scope: apiKeys.scope,
      memberRole: workspaceMembers.role,
    })
    .from(apiKeys)
    // A key dies with its creator's membership: removed members must not
    // keep API access. Viewers' keys can't write either.
    .innerJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.workspaceId, apiKeys.workspaceId),
        eq(workspaceMembers.userId, apiKeys.createdById),
      ),
    )
    .where(
      and(eq(apiKeys.keyHash, hashKey(token)), isNull(apiKeys.revokedAt)),
    )
    .limit(1);

  if (!row) return null;

  const rl = await checkRateLimit({
    key: `api:key:${row.id}`,
    limit: 600,
    windowMinutes: 1,
  });
  if (!rl.ok) return null;

  void db
    .update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, row.id))
    .catch(() => {});

  return {
    workspaceId: row.workspaceId,
    keyId: row.id,
    scope: row.memberRole === "viewer" ? "read" : row.scope,
  };
}

export function requireScope(
  ctx: ApiKeyContext,
  needed: "read" | "write",
): boolean {
  if (needed === "read") return true;
  return ctx.scope === "write";
}
