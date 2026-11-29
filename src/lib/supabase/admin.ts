import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/lib/env";

let admin: SupabaseClient | undefined;

/**
 * Service-role client. Bypasses RLS: only use it in server code after the
 * caller's identity and workspace membership have been checked.
 */
export function getAdminSupabase(): SupabaseClient {
  admin ??= createClient(publicEnv.supabaseUrl, serverEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return admin;
}
