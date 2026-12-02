import Link from "next/link";
import { cancelPostAction, deletePostAction, duplicatePostAction, reschedulePostAction } from "@/app/(app)/compose/actions";
import { ConfirmButton, SubmitButton } from "@/components/confirm-button";
import { StatusBadge } from "@/components/status-badge";
import type { PostRow } from "@/lib/posts";
import { dateToDhakaLocal, formatBst } from "@/lib/time";
import { withBase } from "@/lib/base-path";

export function PostCard({ post, pageName, returnTo, compact = false }: { post: PostRow; pageName: string | null; returnTo: string; compact?: boolean }) {
  const editable = post.status !== "publishing" && post.status !== "published";
  const cancellable = ["draft", "approved", "scheduled", "failed"].includes(post.status);
  const when = post.published_at ?? post.scheduled_at;

  return (
    <article className="card p-5" data-post-id={post.id} aria-labelledby={`post-${post.id}-title`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge status={post.status} />
        <span className="text-fg-3">{when ? formatBst(when) : "সময় ঠিক করা হয়নি"}</span>
        {pageName && <span className="text-fg-4">· {pageName}</span>}
        {post.media?.length > 0 && <span className="text-fg-4">· ছবিসহ</span>}
      </div>
      <p id={`post-${post.id}-title`} className={`mt-3 whitespace-pre-line text-fg ${compact ? "line-clamp-2" : "line-clamp-4"}`} dir="auto">
        {post.caption || <span className="text-fg-4">(ক্যাপশন নেই)</span>}
      </p>
      {post.status === "failed" && post.last_error && (
        <p className="mt-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-danger">
          {post.last_error}
          {post.last_error.includes("আবার কানেক্ট") && (
            <>
              {" "}
              <a href={withBase("/api/meta/connect")} className="font-semibold underline">
                আবার কানেক্ট করুন
              </a>
            </>
          )}
        </p>
      )}
      {post.status === "published" && post.last_error && <p className="mt-3 text-sm text-warning">{post.last_error}</p>}

      {!compact && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {editable && (
            <Link href={`/compose?id=${post.id}`} className="btn-ghost btn-sm">
              এডিট
            </Link>
          )}
          <form action={duplicatePostAction}>
            <input type="hidden" name="id" value={post.id} />
            <input type="hidden" name="return" value={returnTo} />
            <SubmitButton className="btn-ghost btn-sm" pendingText="কপি হচ্ছে…">
              ডুপ্লিকেট
            </SubmitButton>
          </form>
          {cancellable && post.status !== "draft" && (
            <form action={cancelPostAction}>
              <input type="hidden" name="id" value={post.id} />
              <input type="hidden" name="return" value={returnTo} />
              <ConfirmButton className="btn-ghost btn-sm" message="এই পোস্টের শিডিউল বাতিল করবেন?">
                বাতিল
              </ConfirmButton>
            </form>
          )}
          {editable && post.social_account_id && (
            <details className="group">
              <summary className="btn-ghost btn-sm cursor-pointer list-none">রিশিডিউল</summary>
              <form action={reschedulePostAction} className="mt-2 flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={post.id} />
                <input type="hidden" name="return" value={returnTo} />
                <label className="text-xs text-fg-3">
                  নতুন সময় (BST)
                  <input
                    type="datetime-local"
                    name="scheduledLocal"
                    required
                    defaultValue={post.scheduled_at ? dateToDhakaLocal(new Date(post.scheduled_at)) : undefined}
                    className="form-field mt-1 py-2 [color-scheme:dark]"
                  />
                </label>
                <SubmitButton className="btn-primary btn-sm">শিডিউল করুন</SubmitButton>
              </form>
            </details>
          )}
          {post.status !== "publishing" && (
            <form action={deletePostAction} className="ml-auto">
              <input type="hidden" name="id" value={post.id} />
              <input type="hidden" name="return" value={returnTo} />
              <ConfirmButton className="text-sm text-fg-4 hover:text-danger" message="পোস্টটি স্থায়ীভাবে মুছে ফেলবেন? (Facebook-এ পাবলিশ হওয়া পোস্ট পেজ থেকে মুছবে না)">
                মুছুন
              </ConfirmButton>
            </form>
          )}
        </div>
      )}
    </article>
  );
}
