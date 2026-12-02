import type { NextRequest } from "next/server";
import { redirectInApp } from "@/lib/redirect-in-app";
import { getServerSupabase } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth/routes";

/**
 * Post-login router: an explicit safe `next` wins; otherwise new users
 * (no connected Page yet) go to onboarding, everyone else to the dashboard.
 */
export async function GET(request: NextRequest) {
  const supabase = await getServerSupabase();
  // getClaims verifies the session locally (no round trip to Supabase).
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return redirectInApp("/login");

  const next = safeNextPath(request.nextUrl.searchParams.get("next"), "");
  if (next) return redirectInApp(next);

  // RLS limits this count to the user's own workspaces.
  const { count } = await supabase.from("social_accounts").select("id", { count: "exact", head: true });
  return redirectInApp(count && count > 0 ? "/dashboard" : "/onboarding");
}
