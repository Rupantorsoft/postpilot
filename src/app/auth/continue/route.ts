import type { NextRequest } from "next/server";
import { redirectInApp } from "@/lib/redirect-in-app";
import { getServerSupabase } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth/routes";

/**
 * Post-login router: an explicit safe `next` wins; otherwise the first login
 * goes to onboarding and every later one to the dashboard, where the "getting
 * started" steps stay until they are done. Having seen onboarding is kept in
 * the user's own metadata, so it holds on every device.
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
  if (count && count > 0) return redirectInApp("/dashboard");

  // Read from Supabase, not the token: the token keeps the metadata from when it was issued.
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || auth.user.user_metadata?.onboarding_seen) return redirectInApp("/dashboard");

  const { error } = await supabase.auth.updateUser({ data: { onboarding_seen: true } });
  if (error) console.error("Saving onboarding_seen failed", error.message);
  return redirectInApp("/onboarding");
}
