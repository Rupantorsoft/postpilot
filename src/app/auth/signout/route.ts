import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { redirectInApp } from "@/lib/redirect-in-app";
import { publicEnv } from "@/lib/env";
import { sessionCookieOptions } from "@/lib/supabase/session-cookie";

/**
 * Signs out and returns to the login page. With the shared login the forms post to the console instead (SIGN_OUT_PATH). The Supabase client writes its
 * cookie deletions straight onto the redirect response, and any leftover
 * sb-* auth cookies are expired too, so the proxy can never see a stale
 * session and bounce the user back to the dashboard.
 */
async function signOut(request: NextRequest) {
  const response = redirectInApp("/login", 303);
  const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey, {
    cookieOptions: sessionCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });
  // "local": end this browser's session only; other devices stay signed in.
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  for (const { name } of request.cookies.getAll()) {
    if (name.startsWith("sb-")) response.cookies.set(name, "", { path: "/", maxAge: 0 });
  }
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export const POST = signOut;
