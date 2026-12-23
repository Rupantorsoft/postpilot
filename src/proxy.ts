import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";
import { buildExternalLoginUrl, isInAppLogin, isPublicPath } from "@/lib/auth/routes";

/**
 * Refreshes the Supabase session cookie on every request and keeps
 * signed-out visitors away from the app. Authorization itself is enforced
 * again in each page/action and by RLS in the database.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });

  // A session refreshed during this request must reach the browser on redirects too,
  // or it keeps a refresh token that has already been used.
  const withSession = (res: NextResponse) => {
    for (const cookie of response.cookies.getAll()) res.cookies.set(cookie);
    return res;
  };

  const { pathname } = request.nextUrl;

  // Cron and Meta webhooks authenticate themselves; don't touch auth there.
  if (pathname.startsWith("/api/cron/") || pathname.startsWith("/api/meta/deauthorize") || pathname.startsWith("/api/meta/data-deletion")) {
    return response;
  }

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  if (!signedIn && !isPublicPath(pathname)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const next = pathname !== "/" ? pathname + request.nextUrl.search : undefined;
    if (!isInAppLogin(publicEnv.loginUrl)) {
      return withSession(NextResponse.redirect(buildExternalLoginUrl(publicEnv.loginUrl, { next })));
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (next) url.searchParams.set("next", next);
    return withSession(NextResponse.redirect(url));
  }

  if (signedIn && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return withSession(NextResponse.redirect(url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)"],
};
