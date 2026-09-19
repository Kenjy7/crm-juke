import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { after, NextResponse } from "next/server";
import { env } from "@/env";
import { requireWorkspace } from "@/lib/auth";
import { db, withRLS } from "@/lib/db";
import { mailAccounts } from "@/lib/db/schema";
import {
  encryptTokens,
  exchangeCode,
  getMicrosoftProfile,
  OAUTH_COOKIE_PATH,
  OAUTH_STATE_COOKIE,
} from "@/features/mail-accounts/microsoft";
import { syncMailAccount } from "@/features/mail-accounts/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function back(query: string) {
  return NextResponse.redirect(
    `${env.NEXT_PUBLIC_APP_URL}/settings/email?${query}`,
  );
}

export async function GET(req: Request) {
  const { userId, workspaceId } = await requireWorkspace();
  const url = new URL(req.url);

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  cookieStore.delete({ name: OAUTH_STATE_COOKIE, path: OAUTH_COOKIE_PATH });

  if (url.searchParams.get("error")) {
    const reason =
      url.searchParams.get("error_description")?.split("\n")[0] ??
      url.searchParams.get("error") ??
      "denied";
    return back(`error=${encodeURIComponent(reason.slice(0, 200))}`);
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || !expectedState || state !== expectedState) {
    return back("error=invalid_state");
  }

  let accountId: string;
  try {
    const tokens = await exchangeCode(code);
    const profile = await getMicrosoftProfile(tokens.access_token);
    const enc = encryptTokens(tokens);

    const [row] = await withRLS(userId, (tx) =>
      tx
        .insert(mailAccounts)
        .values({
          workspaceId,
          userId,
          provider: "microsoft",
          email: profile.email,
          displayName: profile.displayName,
          ...enc,
        })
        .onConflictDoUpdate({
          target: [
            mailAccounts.workspaceId,
            mailAccounts.userId,
            mailAccounts.provider,
          ],
          // Reconnecting (possibly another mailbox): start a fresh sync
          // round. Already-stored mail is deduped by Message-ID.
          set: {
            email: profile.email,
            displayName: profile.displayName,
            ...enc,
            inboxSyncLink: null,
            sentSyncLink: null,
            lastError: null,
          },
        })
        .returning({ id: mailAccounts.id }),
    );
    if (!row) throw new Error("Could not save mailbox");
    accountId = row.id;
  } catch (e) {
    const message = e instanceof Error ? e.message : "Connection failed";
    return back(`error=${encodeURIComponent(message.slice(0, 200))}`);
  }

  // First sync runs after the redirect so the user isn't kept waiting.
  after(async () => {
    const [account] = await db
      .select()
      .from(mailAccounts)
      .where(eq(mailAccounts.id, accountId))
      .limit(1);
    if (account) await syncMailAccount(account);
  });

  return back("connected=1");
}
