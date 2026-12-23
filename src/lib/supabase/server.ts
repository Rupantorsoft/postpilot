import "server-only";

import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env";
import { sessionCookieOptions } from "./session-cookie";

/**
 * Request-scoped Supabase client acting as the signed-in user (RLS applies).
 * Cookie writes are ignored when called from a Server Component; the proxy
 * refreshes the session on every request instead.
 */
export const getServerSupabase = cache(async (): Promise<SupabaseClient> => {
  const cookieStore = await cookies();
  return createServerClient(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey, {
    cookieOptions: sessionCookieOptions,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component: safe to ignore.
        }
      },
    },
  });
});
