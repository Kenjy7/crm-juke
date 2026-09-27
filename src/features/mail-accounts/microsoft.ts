import "server-only";
import { eq } from "drizzle-orm";
import { env } from "@/env";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { db } from "@/lib/db";
import { mailAccounts, type MailAccount } from "@/lib/db/schema";

// Microsoft 365 / Outlook over Microsoft Graph, using delegated OAuth
// (authorization-code flow). Each user connects their own mailbox.

const GRAPH = "https://graph.microsoft.com/v1.0";
const SCOPES = [
  "offline_access",
  "openid",
  "profile",
  "email",
  "User.Read",
  "Mail.ReadWrite",
  "Mail.Send",
];

export function isMicrosoftConfigured(): boolean {
  return Boolean(
    env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET && env.MAIL_TOKEN_KEY,
  );
}

function authority() {
  return `https://login.microsoftonline.com/${env.MICROSOFT_TENANT_ID ?? "common"}/oauth2/v2.0`;
}

// httpOnly cookie carrying the OAuth `state` between connect and callback.
export const OAUTH_STATE_COOKIE = "ms_oauth_state";
export const OAUTH_COOKIE_PATH = "/api/integrations/microsoft";

export function microsoftRedirectUri() {
  return `${env.NEXT_PUBLIC_APP_URL}/api/integrations/microsoft/callback`;
}

export function buildAuthorizeUrl(state: string) {
  const params = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID ?? "",
    response_type: "code",
    redirect_uri: microsoftRedirectUri(),
    response_mode: "query",
    scope: SCOPES.join(" "),
    state,
    prompt: "select_account",
  });
  return `${authority()}/authorize?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
};

export class MicrosoftAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MicrosoftAuthError";
  }
}

async function requestToken(
  grant: Record<string, string>,
): Promise<TokenResponse> {
  const res = await fetch(`${authority()}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.MICROSOFT_CLIENT_ID ?? "",
      client_secret: env.MICROSOFT_CLIENT_SECRET ?? "",
      scope: SCOPES.join(" "),
      ...grant,
    }),
  });
  const json = (await res.json().catch(() => null)) as
    | (TokenResponse & { error?: string; error_description?: string })
    | null;
  if (!res.ok || !json?.access_token) {
    throw new MicrosoftAuthError(
      json?.error_description?.split("\n")[0] ??
        json?.error ??
        `Token request failed (${res.status})`,
    );
  }
  return json;
}

export function exchangeCode(code: string) {
  return requestToken({
    grant_type: "authorization_code",
    code,
    redirect_uri: microsoftRedirectUri(),
  });
}

export async function graphFetch<T>(
  accessToken: string,
  pathOrUrl: string,
  init: RequestInit & { prefer?: string[] } = {},
): Promise<T> {
  const { prefer, headers, ...rest } = init;
  const res = await fetch(
    pathOrUrl.startsWith("https://") ? pathOrUrl : `${GRAPH}${pathOrUrl}`,
    {
      ...rest,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        ...(prefer?.length ? { Prefer: prefer.join(", ") } : {}),
        ...headers,
      },
    },
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(
      `Microsoft Graph ${res.status}: ${body?.error?.message ?? res.statusText}`,
    );
  }
  if (res.status === 202 || res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function getMicrosoftProfile(accessToken: string) {
  const me = await graphFetch<{
    mail: string | null;
    userPrincipalName: string;
    displayName: string | null;
  }>(accessToken, "/me?$select=mail,userPrincipalName,displayName");
  return {
    email: (me.mail ?? me.userPrincipalName).toLowerCase(),
    displayName: me.displayName,
  };
}

export function encryptTokens(tokens: TokenResponse, previousRefresh?: string) {
  const refresh = tokens.refresh_token ?? previousRefresh;
  if (!refresh) {
    throw new MicrosoftAuthError(
      "Microsoft did not return a refresh token (offline_access missing?)",
    );
  }
  return {
    accessTokenEnc: encryptSecret(tokens.access_token),
    refreshTokenEnc: encryptSecret(refresh),
    tokenExpiresAt: new Date(Date.now() + tokens.expires_in * 1000),
  };
}

/**
 * Returns a usable access token, refreshing (and persisting the rotated
 * tokens) when it expires within two minutes. Uses the service-role db —
 * called from both user actions and the cron sync.
 */
export async function getAccessToken(account: MailAccount): Promise<string> {
  if (account.tokenExpiresAt.getTime() - Date.now() > 2 * 60 * 1000) {
    return decryptSecret(account.accessTokenEnc);
  }
  const refreshToken = decryptSecret(account.refreshTokenEnc);
  const tokens = await requestToken({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  const enc = encryptTokens(tokens, refreshToken);
  await db.update(mailAccounts).set(enc).where(eq(mailAccounts.id, account.id));
  Object.assign(account, enc);
  return tokens.access_token;
}

export type GraphSendInput = {
  to: string;
  subject: string;
  text: string;
  // When set, the mail goes out as HTML with `text` as the fallback we log.
  html?: string;
  attachments?: { filename: string; content: Buffer }[];
};

/**
 * Sends from the user's own mailbox. We create a draft first (rather than
 * /sendMail) so we learn the Internet Message-ID up front — the Sent Items
 * sync then dedups against the row we write right away.
 */
export async function sendViaGraph(accessToken: string, input: GraphSendInput) {
  const draft = await graphFetch<{
    id: string;
    internetMessageId: string | null;
    conversationId: string | null;
  }>(accessToken, "/me/messages", {
    method: "POST",
    body: JSON.stringify({
      subject: input.subject,
      body: input.html
        ? { contentType: "HTML", content: input.html }
        : { contentType: "Text", content: input.text },
      toRecipients: [{ emailAddress: { address: input.to } }],
      attachments: input.attachments?.map((a) => ({
        "@odata.type": "#microsoft.graph.fileAttachment",
        name: a.filename,
        contentType: a.filename.endsWith(".pdf")
          ? "application/pdf"
          : "application/octet-stream",
        contentBytes: a.content.toString("base64"),
      })),
    }),
  });
  await graphFetch<void>(accessToken, `/me/messages/${draft.id}/send`, {
    method: "POST",
  });
  return {
    internetMessageId: draft.internetMessageId,
    conversationId: draft.conversationId,
  };
}
