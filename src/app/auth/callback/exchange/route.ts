import type { NextRequest } from "next/server";
import { redirectInApp } from "@/lib/redirect-in-app";
import { getServerSupabase } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth/routes";

/** PKCE: exchange `?code=` for a session (cookies are writable in route handlers). */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"), "");

  const fail = (errorCode: string, description = "") => {
    const qs = new URLSearchParams({ error: errorCode, error_code: errorCode });
    if (description) qs.set("error_description", description);
    return redirectInApp(`/auth/callback?${qs}`);
  };

  if (!code) return fail("validation_failed");

  const supabase = await getServerSupabase();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return fail(error.code ?? "unexpected_failure", error.message);

  return redirectInApp(`/auth/continue${next ? `?next=${encodeURIComponent(next)}` : ""}`);
}
