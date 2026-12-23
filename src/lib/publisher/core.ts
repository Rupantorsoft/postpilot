import { GraphError, type GraphClient } from "@/lib/meta/graph";

/**
 * Publisher core: everything the cron endpoint does, with I/O injected so
 * it can be unit tested. The database RPC `claim_due_posts` does the atomic
 * claiming (FOR UPDATE SKIP LOCKED); this module decides what happens next.
 */
export const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 60_000;
/** Stop starting new posts after this long, so the last one finishes within the route's maxDuration. */
export const RUN_BUDGET_MS = 50_000;

/** The image could not be read from storage. Nothing was sent to Facebook, so it is safe to retry. */
class MediaError extends Error {}

/** Exponential backoff: 1 min after the 1st failure, 4 min after the 2nd. */
export function retryDelayMs(attemptsSoFar: number): number {
  return BASE_DELAY_MS * 4 ** Math.max(0, attemptsSoFar - 1);
}

export type MediaItem = { path: string; type: "image"; mime?: string };

export type ClaimedPost = {
  id: string;
  workspace_id: string;
  social_account_id: string | null;
  caption: string;
  first_comment: string | null;
  media: MediaItem[] | null;
  attempts: number; // already incremented by the claim
  status: string;
};

export type PageAccount = {
  id: string;
  page_id: string;
  encrypted_page_token: string;
  token_status: "active" | "expired" | "revoked";
};

export type PublisherDeps = {
  claim(limit: number): Promise<ClaimedPost[]>;
  releaseStuck(): Promise<number>;
  getAccount(id: string): Promise<PageAccount | null>;
  decrypt(ciphertext: string): string;
  signMediaUrl(path: string): Promise<string>;
  graph: Pick<GraphClient, "publishText" | "publishPhoto" | "comment">;
  markPublished(id: string, data: { fbPostId: string; fbCommentId: string | null; publishedAt: Date; note: string | null }): Promise<void>;
  markRetry(id: string, data: { nextAttemptAt: Date; lastError: string }): Promise<void>;
  markFailed(id: string, data: { lastError: string }): Promise<void>;
  markTokenExpired(accountId: string): Promise<void>;
  audit(entry: { workspaceId: string; action: "post.publish" | "post.publish_failed" | "page.token_expired"; targetId: string; details?: Record<string, unknown> }): Promise<void>;
  now(): Date;
};

export type PublishOutcome = { id: string; result: "published" | "retry" | "failed"; error?: string };

export function bnGraphError(err: unknown): string {
  if (err instanceof GraphError) {
    switch (err.kind) {
      case "token_expired":
        return "Facebook পেজের অনুমতির মেয়াদ শেষ হয়ে গেছে। পেজটি আবার কানেক্ট করুন।";
      case "permission":
        return "এই পেজে পোস্ট করার অনুমতি নেই। পেজে আপনার অ্যাডমিন/এডিটর অনুমতি আছে কিনা দেখে আবার কানেক্ট করুন।";
      case "rate_limited":
        return "Facebook সাময়িকভাবে অনুরোধ সীমিত করেছে। কিছুক্ষণ পর আবার চেষ্টা করা হবে।";
      case "transient":
        return "Facebook-এর সাথে সংযোগে সাময়িক সমস্যা হয়েছে।";
      case "unknown_outcome":
        return "Facebook সময়মতো উত্তর দেয়নি, তাই এটি পেজে গেছে কিনা নিশ্চিত নয়। আগে পেজটি দেখে নিন, না গেলে আবার চেষ্টা করুন।";
      default:
        return `Facebook পোস্টটি গ্রহণ করেনি: ${err.message}`;
    }
  }
  if (err instanceof MediaError) return "পোস্টের ছবিটি প্রস্তুত করা যায়নি।";
  return "অজানা একটি সমস্যার কারণে পোস্টটি পাবলিশ করা যায়নি।";
}

async function publishOne(post: ClaimedPost, deps: PublisherDeps): Promise<PublishOutcome> {
  const account = post.social_account_id ? await deps.getAccount(post.social_account_id) : null;
  if (!account) {
    const lastError = "এই পোস্টের Facebook পেজটি আর কানেক্টেড নেই।";
    await deps.markFailed(post.id, { lastError });
    return { id: post.id, result: "failed", error: lastError };
  }
  if (account.token_status !== "active") {
    const lastError = "Facebook পেজের অনুমতির মেয়াদ শেষ হয়ে গেছে। পেজটি আবার কানেক্ট করুন।";
    await deps.markFailed(post.id, { lastError });
    return { id: post.id, result: "failed", error: lastError };
  }

  let fbPostId: string;
  try {
    const token = deps.decrypt(account.encrypted_page_token);
    const image = (post.media ?? []).find((m) => m.type === "image");
    if (image) {
      const url = await deps.signMediaUrl(image.path).catch((e: unknown) => {
        throw new MediaError(e instanceof Error ? e.message : String(e));
      });
      const res = await deps.graph.publishPhoto(account.page_id, token, url, post.caption);
      fbPostId = res.post_id ?? res.id;
    } else {
      const res = await deps.graph.publishText(account.page_id, token, post.caption);
      fbPostId = res.id;
    }
  } catch (err) {
    const lastError = bnGraphError(err);
    if (err instanceof GraphError && err.kind === "token_expired") {
      await deps.markTokenExpired(account.id);
      await deps.audit({ workspaceId: post.workspace_id, action: "page.token_expired", targetId: account.id });
    }
    const retryable = err instanceof GraphError ? err.retryable : err instanceof MediaError;
    if (retryable && post.attempts < MAX_ATTEMPTS) {
      const nextAttemptAt = new Date(deps.now().getTime() + retryDelayMs(post.attempts));
      await deps.markRetry(post.id, { nextAttemptAt, lastError });
      return { id: post.id, result: "retry", error: lastError };
    }
    await deps.markFailed(post.id, { lastError });
    await deps.audit({
      workspaceId: post.workspace_id,
      action: "post.publish_failed",
      targetId: post.id,
      details: { attempts: post.attempts, error: err instanceof Error ? err.message : String(err) },
    });
    return { id: post.id, result: "failed", error: lastError };
  }

  // The post is live. A failing first comment must not cause a re-publish.
  let fbCommentId: string | null = null;
  let note: string | null = null;
  if (post.first_comment?.trim()) {
    try {
      const token = deps.decrypt(account.encrypted_page_token);
      fbCommentId = (await deps.graph.comment(fbPostId, token, post.first_comment.trim())).id;
    } catch (err) {
      note = `পোস্ট পাবলিশ হয়েছে, কিন্তু প্রথম কমেন্টটি দেওয়া যায়নি। ${bnGraphError(err)}`;
    }
  }

  await deps.markPublished(post.id, { fbPostId, fbCommentId, publishedAt: deps.now(), note });
  await deps.audit({ workspaceId: post.workspace_id, action: "post.publish", targetId: post.id, details: { fb_post_id: fbPostId } });
  return { id: post.id, result: "published" };
}

export async function runPublisher(deps: PublisherDeps, opts: { limit?: number } = {}) {
  const released = await deps.releaseStuck();
  const limit = opts.limit ?? 10;
  const startedAt = deps.now().getTime();
  const outcomes: PublishOutcome[] = [];
  // One at a time: keeps us well inside Graph API rate limits, and a run that
  // is cut short never leaves claimed posts it did not get to.
  while (outcomes.length < limit && deps.now().getTime() - startedAt < RUN_BUDGET_MS) {
    const [post] = await deps.claim(1);
    if (!post) break;
    try {
      outcomes.push(await publishOne(post, deps));
    } catch (err) {
      // Bookkeeping failed; leave the row in 'publishing' so release_stuck_posts flags it.
      outcomes.push({ id: post.id, result: "failed", error: err instanceof Error ? err.message : String(err) });
    }
  }
  return { released, claimed: outcomes.length, outcomes };
}
