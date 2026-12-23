import type { Metadata } from "next";
import Link from "next/link";
import { Composer } from "./composer";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { listPages } from "@/lib/data/pages";
import { canEdit, requireWorkspace } from "@/lib/data/session";
import { MEDIA_BUCKET } from "@/lib/media";
import { POST_COLUMNS, type PostRow } from "@/lib/posts";
import { getServerSupabase } from "@/lib/supabase/server";
import { dateToDhakaLocal } from "@/lib/time";

export const metadata: Metadata = { title: "কম্পোজ" };

export default async function ComposePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const workspace = await requireWorkspace();
  const pagesPromise = listPages(workspace.id);
  pagesPromise.catch(() => {}); // awaited below; avoid an unhandled rejection on early return

  if (!canEdit(workspace.role)) {
    return <p className="notice-error">পোস্ট তৈরি করার অনুমতি আপনার নেই।</p>;
  }

  let post: PostRow | null = null;
  let previewUrl: string | null = null;
  if (id && /^[0-9a-f-]{36}$/.test(id)) {
    const supabase = await getServerSupabase();
    const { data } = await supabase.from("posts").select(POST_COLUMNS).eq("id", id).eq("workspace_id", workspace.id).maybeSingle();
    post = (data as PostRow | null) ?? null;
    const media = post?.media?.[0];
    if (media) {
      const { data: signed } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(media.path, 3600);
      previewUrl = signed?.signedUrl ?? null;
    }
  }
  const now = new Date();
  const allPages = await pagesPromise;
  const hasActivePage = allPages.some((p) => p.token_status === "active");
  // Keep the post's own page in the list even when it must be reconnected. Without it the
  // select would silently fall back to another page.
  const pages = allPages.filter((p) => p.token_status === "active" || p.id === post?.social_account_id);
  const locked = post && (post.status === "publishing" || post.status === "published");

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={post ? "পোস্ট এডিট করুন" : "নতুন পোস্ট"} description="ক্যাপশন লিখুন, ছবি দিন, আর সময় ঠিক করে দিন — বাকিটা Post Pilot সামলাবে।" />
      {!hasActivePage && (
        <div className="notice-info mb-6 flex flex-wrap items-center justify-between gap-3">
          <span>শিডিউল করতে আগে একটি Facebook পেজ কানেক্ট করুন। ততক্ষণ ড্রাফট সেভ করে রাখতে পারেন।</span>
          <Link href="/pages" className="btn-primary btn-sm">
            <Icon name="facebook" className="h-4 w-4" /> পেজ কানেক্ট করুন
          </Link>
        </div>
      )}
      {locked ? (
        <p className="notice-info">এই পোস্টটি ইতিমধ্যে পাবলিশ হয়েছে বা হচ্ছে, তাই এডিট করা যাবে না।</p>
      ) : (
        <Composer
          workspaceId={workspace.id}
          minLocal={dateToDhakaLocal(now)}
          defaultWhen={dateToDhakaLocal(new Date(Math.ceil((now.getTime() + 60 * 60_000) / (15 * 60_000)) * 15 * 60_000))}
          pages={pages.map((p) => ({ id: p.id, name: p.page_name, active: p.token_status === "active" }))}
          initial={
            post
              ? {
                  id: post.id,
                  caption: post.caption,
                  firstComment: post.first_comment ?? "",
                  socialAccountId: post.social_account_id ?? "",
                  scheduledLocal: post.scheduled_at ? dateToDhakaLocal(new Date(post.scheduled_at)) : "",
                  mediaPath: post.media?.[0]?.path ?? "",
                  mediaMime: post.media?.[0]?.mime ?? "",
                  previewUrl,
                  lastError: post.status === "failed" ? post.last_error : null,
                }
              : null
          }
        />
      )}
    </div>
  );
}
