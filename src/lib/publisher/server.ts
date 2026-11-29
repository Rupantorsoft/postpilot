import "server-only";

import { decryptToken } from "@/lib/crypto";
import { serverEnv } from "@/lib/env";
import { getGraph } from "@/lib/meta/server";
import { MAX_ATTEMPTS, type PublisherDeps } from "@/lib/publisher/core";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { MEDIA_BUCKET } from "@/lib/media";

/** Wires the publisher core to Supabase (service role) and the Graph API. */
export function createPublisherDeps(): PublisherDeps {
  const db = getAdminSupabase();
  const key = serverEnv("TOKEN_ENCRYPTION_KEY");

  const must = (error: { message: string } | null) => {
    if (error) throw new Error(error.message);
  };

  return {
    async claim(limit) {
      const { data, error } = await db.rpc("claim_due_posts", { p_limit: limit, p_max_attempts: MAX_ATTEMPTS });
      must(error);
      return data ?? [];
    },
    async releaseStuck() {
      const { data, error } = await db.rpc("release_stuck_posts");
      must(error);
      return Number(data ?? 0);
    },
    async getAccount(id) {
      const { data, error } = await db
        .from("social_accounts")
        .select("id, page_id, encrypted_page_token, token_status")
        .eq("id", id)
        .maybeSingle();
      must(error);
      return data;
    },
    decrypt: (c) => decryptToken(c, key),
    async signMediaUrl(path) {
      const { data, error } = await db.storage.from(MEDIA_BUCKET).createSignedUrl(path, 60 * 60);
      must(error);
      if (!data?.signedUrl) throw new Error("Could not sign media URL");
      return data.signedUrl;
    },
    graph: getGraph(),
    async markPublished(id, d) {
      const { error } = await db
        .from("posts")
        .update({
          status: "published",
          fb_post_id: d.fbPostId,
          fb_comment_id: d.fbCommentId,
          published_at: d.publishedAt.toISOString(),
          last_error: d.note,
        })
        .eq("id", id)
        .eq("status", "publishing");
      must(error);
    },
    async markRetry(id, d) {
      const { error } = await db
        .from("posts")
        .update({ status: "scheduled", next_attempt_at: d.nextAttemptAt.toISOString(), last_error: d.lastError })
        .eq("id", id)
        .eq("status", "publishing");
      must(error);
    },
    async markFailed(id, d) {
      const { error } = await db.from("posts").update({ status: "failed", last_error: d.lastError }).eq("id", id).eq("status", "publishing");
      must(error);
    },
    async markTokenExpired(accountId) {
      const { error } = await db
        .from("social_accounts")
        .update({ token_status: "expired", token_checked_at: new Date().toISOString() })
        .eq("id", accountId);
      must(error);
    },
    async audit(entry) {
      await db.from("audit_log").insert({
        workspace_id: entry.workspaceId,
        action: entry.action,
        target_id: entry.targetId,
        details: entry.details ?? {},
      });
    },
    now: () => new Date(),
  };
}
