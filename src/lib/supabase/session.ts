import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/env";

// Paths that must be reachable without a Supabase session.
// - /login, /signup, /reset-password, /update-password, /auth — auth UI.
// - /api/webhooks, /api/cron — third-party callers (Stripe, email providers,
//   Netlify scheduled functions) cannot present user cookies; they auth via signed bodies
//   or bearer tokens enforced by the route handlers themselves.
// - /q — public share links for quote acceptance / PDF.
// - /f, /api/forms — hosted/embedded lead forms.
// - /api/m, /u — campaign tracking pixels, click redirects and the
//   unsubscribe page: links opened from someone's mailbox.
const PUBLIC_PATH_PREFIXES = [
  "/login",
  "/signup",
  "/reset-password",
  "/update-password",
  "/auth",
  "/invite/",
  "/api/webhooks",
  "/api/cron",
  "/api/forms",
  "/f/",
  "/api/v1",
  "/api/m/",
  "/u/",
  "/q/",
  "/i/",
  "/portal/",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATH_PREFIXES.some((p) => pathname.startsWith(p));
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Do not put code between createServerClient and getUser — Supabase docs.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublic = isPublicPath(pathname);

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // Authed users hitting auth pages or the root get sent to their dashboard.
  if (
    user &&
    (pathname === "/login" || pathname === "/signup" || pathname === "/")
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return response;
}
