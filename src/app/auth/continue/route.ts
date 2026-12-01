import { NextResponse, type NextRequest } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth/routes";

/**
 * Post-login router: an explicit safe `next` wins; otherwise new users
 * (no connected Page yet) go to onboarding, everyone else to the dashboard.
 */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const supabase = await getServerSupabase();
  // getClaims verifies the session locally (no round trip to Supabase).
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return NextResponse.redirect(new URL("/login", origin));

  const next = safeNextPath(request.nextUrl.searchParams.get("next"), "");
  if (next) return NextResponse.redirect(new URL(next, origin));

  // RLS limits this count to the user's own workspaces.
  const { count } = await supabase.from("social_accounts").select("id", { count: "exact", head: true });
  return NextResponse.redirect(new URL(count && count > 0 ? "/dashboard" : "/onboarding", origin));
}
