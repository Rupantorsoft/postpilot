import "server-only";

import { timingSafeEqual } from "node:crypto";
import { getAdminSupabase } from "@/lib/supabase/admin";

let cached: { value: string; at: number } | null = null;
const TTL_MS = 5 * 60 * 1000;

/** The key Supabase's pg_cron job sends (public.cron_keys, service role only). Cached for a few minutes. */
async function databaseKey(): Promise<string | null> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const { data, error } = await getAdminSupabase().from("cron_keys").select("secret").eq("name", "publisher").maybeSingle();
  if (error || !data?.secret) return null;
  cached = { value: data.secret as string, at: Date.now() };
  return cached.value;
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * True when the Authorization header carries CRON_SECRET (Vercel Cron, e2e)
 * or the database key (Supabase pg_cron, used on the Hobby plan).
 */
export async function isPublisherCaller(header: string, cronSecret: string | undefined): Promise<boolean> {
  if (!header.startsWith("Bearer ")) return false;
  if (cronSecret && same(header, `Bearer ${cronSecret}`)) return true;
  const key = await databaseKey();
  return Boolean(key) && same(header, `Bearer ${key}`);
}
