import { NextResponse, type NextRequest } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth/routes";

/** PKCE: exchange `?code=` for a session (cookies are writable in route handlers). */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"), "");

  const fail = (errorCode: string, description = "") => {
    const to = new URL("/auth/callback", url.origin);
    to.searchParams.set("error", errorCode);
    to.searchParams.set("error_code", errorCode);
    if (description) to.searchParams.set("error_description", description);
    return NextResponse.redirect(to);
  };

  if (!code) return fail("validation_failed");

  const supabase = await getServerSupabase();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return fail(error.code ?? "unexpected_failure", error.message);

  const to = new URL("/auth/continue", url.origin);
  if (next) to.searchParams.set("next", next);
  return NextResponse.redirect(to);
}
