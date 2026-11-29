import type { Metadata } from "next";
import Link from "next/link";
import { BetaPill } from "@/components/beta-pill";
import { Icon } from "@/components/icons";
import { PostCard } from "@/components/post-card";
import { listPages } from "@/lib/data/pages";
import { requireUser, requireWorkspace } from "@/lib/data/session";
import { POST_COLUMNS, type PostRow } from "@/lib/posts";
import { getServerSupabase } from "@/lib/supabase/server";
import { toBengaliDigits } from "@/lib/time";

export const metadata: Metadata = { title: "ড্যাশবোর্ড" };

export default async function DashboardPage() {
  const [user, workspace] = await Promise.all([requireUser(), requireWorkspace()]);
  const supabase = await getServerSupabase();
  const pages = await listPages(workspace.id);
  const pageNames = new Map(pages.map((p) => [p.id, p.page_name]));

  const [{ data: upcomingData }, { count: publishedCount }, { count: failedCount }, { count: draftCount }] = await Promise.all([
    supabase
      .from("posts")
      .select(POST_COLUMNS)
      .eq("workspace_id", workspace.id)
      .in("status", ["scheduled", "publishing"])
      .order("scheduled_at")
      .limit(6),
    supabase.from("posts").select("id", { count: "exact", head: true }).eq("workspace_id", workspace.id).eq("status", "published"),
    supabase.from("posts").select("id", { count: "exact", head: true }).eq("workspace_id", workspace.id).eq("status", "failed"),
    supabase.from("posts").select("id", { count: "exact", head: true }).eq("workspace_id", workspace.id).eq("status", "draft"),
  ]);
  const upcoming = (upcomingData ?? []) as PostRow[];
  const expired = pages.filter((p) => p.token_status !== "active");

  const stats = [
    { label: "আসন্ন পোস্ট", value: upcoming.length, tone: "text-emerald-300" },
    { label: "পাবলিশড", value: publishedCount ?? 0, tone: "text-brand-300" },
    { label: "ড্রাফট", value: draftCount ?? 0, tone: "text-slate-200" },
    { label: "ব্যর্থ", value: failedCount ?? 0, tone: "text-rose-300" },
  ];

  return (
    <>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2">
            <BetaPill />
          </div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">স্বাগতম, {user.fullName}!</h1>
          <p className="mt-1.5 text-slate-400">আপনার পেজের পোস্টিং এক নজরে।</p>
        </div>
        <Link href="/compose" className="btn-primary">
          <Icon name="plus" className="h-4 w-4" /> নতুন পোস্ট
        </Link>
      </div>

      {expired.length > 0 && (
        <div className="notice-error mb-6 flex flex-wrap items-center justify-between gap-3" role="alert">
          <span>
            {expired.map((p) => p.page_name).join(", ")} — Facebook অনুমতির মেয়াদ শেষ। শিডিউল করা পোস্ট পাবলিশ হবে না।
          </span>
          <a href="/api/meta/connect" className="btn-danger btn-sm">
            আবার কানেক্ট করুন
          </a>
        </div>
      )}
      {pages.length === 0 && (
        <div className="notice-info mb-6 flex flex-wrap items-center justify-between gap-3">
          <span>শুরু করতে আপনার Facebook পেজ কানেক্ট করুন।</span>
          <a href="/api/meta/connect" className="btn-primary btn-sm">
            <Icon name="facebook" className="h-4 w-4" /> Facebook পেজ কানেক্ট করুন
          </a>
        </div>
      )}

      <dl className="mb-10 grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card p-5">
            <dt className="text-sm text-slate-400">{s.label}</dt>
            <dd className={`mt-1 font-display text-3xl font-bold ${s.tone}`}>{toBengaliDigits(s.value)}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="upcoming-heading">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="upcoming-heading" className="text-lg font-semibold text-white">
            আসন্ন শিডিউলড পোস্ট
          </h2>
          <Link href="/calendar?view=list" className="text-sm text-brand-300 hover:text-brand-200">
            সব দেখুন →
          </Link>
        </div>
        {upcoming.length === 0 ? (
          <div className="card text-center">
            <p className="text-slate-300">এখনো কোনো পোস্ট শিডিউল করা নেই।</p>
            <Link href="/compose" className="btn-primary mt-4">
              প্রথম পোস্ট শিডিউল করুন
            </Link>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {upcoming.map((p) => (
              <PostCard key={p.id} post={p} pageName={pageNames.get(p.social_account_id ?? "") ?? null} returnTo="/dashboard" />
            ))}
          </div>
        )}
      </section>

      <section className="card mt-10 flex flex-col gap-3 border-brand-400/20 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="card-title flex items-center gap-2">
            <Icon name="spark" className="h-5 w-5 text-brand-300" /> শীঘ্রই আসছে: AI চ্যাট ও Brand DNA
          </h2>
          <p className="text-sm text-slate-400">চ্যাট করে ৩/৭/৩০ দিনের পোস্ট বানান — আপনার পেজের ভাষা ও স্টাইলে।</p>
        </div>
        <Link href="/chat" className="btn-ghost btn-sm">
          বিস্তারিত
        </Link>
      </section>
    </>
  );
}
