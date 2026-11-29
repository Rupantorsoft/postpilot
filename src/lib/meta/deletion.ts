import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { MEDIA_BUCKET } from "@/lib/media";

/** Removes the storage objects referenced by the given posts' media. */
export async function removeMediaForPosts(db: SupabaseClient, posts: Array<{ media: unknown }>) {
  const paths = posts.flatMap((p) => (Array.isArray(p.media) ? p.media : [])).map((m) => (m as { path?: string }).path).filter((p): p is string => Boolean(p));
  for (let i = 0; i < paths.length; i += 100) {
    await db.storage.from(MEDIA_BUCKET).remove(paths.slice(i, i + 100));
  }
}

/**
 * Deletes every Page connection (tokens included) made by a Facebook user,
 * plus the posts and media tied to those Pages. Service-role client only.
 */
export async function deleteSocialAccounts(db: SupabaseClient, filter: { fbUserId?: string; accountId?: string }) {
  let query = db.from("social_accounts").select("id, workspace_id, page_id");
  if (filter.fbUserId) query = query.eq("fb_user_id", filter.fbUserId);
  if (filter.accountId) query = query.eq("id", filter.accountId);
  const { data: accounts, error } = await query;
  if (error) throw new Error(error.message);
  if (!accounts?.length) return [];

  const ids = accounts.map((a) => a.id);
  const { data: posts } = await db.from("posts").select("media").in("social_account_id", ids);
  await removeMediaForPosts(db, posts ?? []);

  // posts.social_account_id is ON DELETE CASCADE, so this removes them too.
  const { error: delError } = await db.from("social_accounts").delete().in("id", ids);
  if (delError) throw new Error(delError.message);
  return accounts;
}
