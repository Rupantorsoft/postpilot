"use client";

import { createBrowserClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { SHARED_SESSION } from "./session-cookie";
import { sharedAccessToken } from "./shared-token";

let client: SupabaseClient | undefined;

/**
 * Browser Supabase client. With the shared login it has no `auth`: the console signs people in and out. With Post
 * Pilot's own login it uses the PKCE flow and keeps the session in cookies.
 */
export function getBrowserSupabase(): SupabaseClient {
  client ??= SHARED_SESSION
    ? createClient(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey, { accessToken: sharedAccessToken })
    : createBrowserClient(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey);
  return client;
}
