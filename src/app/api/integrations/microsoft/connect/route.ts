import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { env } from "@/env";
import { requireWorkspace } from "@/lib/auth";
import {
  buildAuthorizeUrl,
  isMicrosoftConfigured,
  OAUTH_COOKIE_PATH,
  OAUTH_STATE_COOKIE,
} from "@/features/mail-accounts/microsoft";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Starts "Connect Outlook": a random state in an httpOnly cookie guards the
// callback against CSRF, then we hand the browser to Microsoft's login.
export async function GET() {
  await requireWorkspace();

  if (!isMicrosoftConfigured()) {
    return NextResponse.redirect(
      `${env.NEXT_PUBLIC_APP_URL}/settings/email?error=not_configured`,
    );
  }

  const state = randomBytes(24).toString("base64url");
  const cookieStore = await cookies();
  cookieStore.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: env.NEXT_PUBLIC_APP_URL.startsWith("https://"),
    sameSite: "lax",
    path: OAUTH_COOKIE_PATH,
    maxAge: 10 * 60,
  });

  return NextResponse.redirect(buildAuthorizeUrl(state));
}
