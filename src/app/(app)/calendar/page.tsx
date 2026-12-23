import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { PostCard } from "@/components/post-card";
import { StatusBadge } from "@/components/status-badge";
import { isDayKey, monthGrid, shiftMonth, todayKey, weekDays } from "@/lib/calendar";
import { listPages } from "@/lib/data/pages";
import { requireWorkspace } from "@/lib/data/session";
import { POST_COLUMNS, type PostRow } from "@/lib/posts";
import { getServerSupabase } from "@/lib/supabase/server";
import { BN_WEEKDAYS_LONG, BN_WEEKDAYS_SHORT, addDaysToKey, dhakaDayKey, dhakaDayStart, formatBstDate, formatBstTime, formatMonthKey, toBengaliDigits, weekdayOfKey } from "@/lib/time";

export const metadata: Metadata = { title: "ক্যালেন্ডার" };

type View = "month" | "week" | "list";

const DONE: Record<string, string> = {
  cancelled: "পোস্টের শিডিউল বাতিল করা হয়েছে।",
  duplicated: "পোস্টটির একটি কপি ড্রাফট হিসেবে তৈরি হয়েছে।",
  rescheduled: "নতুন সময়ে শিডিউল করা হয়েছে।",
  deleted: "পোস্টটি মুছে ফেলা হয়েছে।",
};
const ERRORS: Record<string, string> = {
  time: "সময়টি সঠিক নয় বা পেরিয়ে গেছে।",
  page: "এই পেজের Facebook অনুমতির মেয়াদ শেষ। আগে পেজটি আবার কানেক্ট করুন, তারপর শিডিউল করুন।",
  copy: "পোস্টটি কপি করা যায়নি। আবার চেষ্টা করুন।",
  state: "এই অবস্থায় পোস্টটি পরিবর্তন করা যাবে না।",
  forbidden: "এই কাজটি করার অনুমতি আপনার নেই।",
  notfound: "পোস্টটি খুঁজে পাওয়া যায়নি।",
};

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const view: View = sp.view === "week" || sp.view === "list" ? sp.view : "month";
  const today = todayKey();
  const day = isDayKey(sp.date) ? sp.date : today;

  const workspace = await requireWorkspace();
  const supabase = await getServerSupabase();
  const pagesPromise = listPages(workspace.id);

  const days = view === "month" ? monthGrid(day) : view === "week" ? weekDays(day) : [];
  let query = supabase.from("posts").select(POST_COLUMNS).eq("workspace_id", workspace.id);
  if (view === "list") {
    query = query.order("scheduled_at", { ascending: false, nullsFirst: true }).limit(200);
  } else {
    const from = dhakaDayStart(days[0]).toISOString();
    const to = dhakaDayStart(addDaysToKey(days[days.length - 1], 1)).toISOString();
    query = query.gte("scheduled_at", from).lt("scheduled_at", to).order("scheduled_at");
  }
  const [{ data }, pages] = await Promise.all([query, pagesPromise]);
  const pageNames = new Map(pages.map((p) => [p.id, p.page_name]));
  const posts = (data ?? []) as PostRow[];

  const byDay = new Map<string, PostRow[]>();
  for (const p of posts) {
    if (!p.scheduled_at) continue;
    const k = dhakaDayKey(new Date(p.published_at ?? p.scheduled_at));
    byDay.set(k, [...(byDay.get(k) ?? []), p]);
  }

  const link = (v: View, d = day) => `/calendar?view=${v}&date=${d}`;
  const prev = view === "month" ? shiftMonth(day, -1) : addDaysToKey(day, -7);
  const next = view === "month" ? shiftMonth(day, 1) : addDaysToKey(day, 7);
  const returnTo = link(view);
  const headerOrder = Array.from({ length: 7 }, (_, i) => (6 + i) % 7);

  const upcoming = posts.filter((p) => p.scheduled_at && ["scheduled", "publishing", "approved"].includes(p.status)).sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!));
  const others = posts.filter((p) => !upcoming.includes(p));

  return (
    <>
      <PageHeader
        title="ক্যালেন্ডার"
        description="সব পোস্ট এক নজরে — সময় বাংলাদেশ সময় (BST) অনুযায়ী।"
        actions={
          <Link href="/compose" className="btn-primary btn-sm">
            <Icon name="plus" className="h-4 w-4" /> নতুন পোস্ট
          </Link>
        }
      />

      <div aria-live="polite" className="mb-4 space-y-3 empty:hidden">
        {sp.saved === "scheduled" && <p className="notice-success">পোস্ট শিডিউল হয়েছে! নির্ধারিত সময়ে নিজে থেকেই পাবলিশ হবে।</p>}
        {sp.saved === "draft" && <p className="notice-success">ড্রাফট সেভ হয়েছে।</p>}
        {sp.done && DONE[sp.done] && <p className="notice-success">{DONE[sp.done]}</p>}
        {sp.error && (
          <p className="notice-error" role="alert">
            {ERRORS[sp.error] ?? ERRORS.state}
          </p>
        )}
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="ক্যালেন্ডার ভিউ" className="inline-flex rounded-full border border-fg/10 p-1">
          {(
            [
              ["month", "মাস"],
              ["week", "সপ্তাহ"],
              ["list", "তালিকা"],
            ] as const
          ).map(([v, label]) => (
            <Link
              key={v}
              role="tab"
              aria-selected={view === v}
              href={link(v)}
              className={`rounded-full px-4 py-1.5 text-sm ${view === v ? "bg-brand-400 font-semibold text-ink-950" : "text-fg-3 hover:text-fg"}`}
            >
              {label}
            </Link>
          ))}
        </div>
        {view !== "list" && (
          <div className="flex items-center gap-2">
            <Link href={link(view, prev)} className="btn-ghost btn-sm" aria-label="আগের">
              ‹
            </Link>
            <span className="min-w-36 text-center font-semibold text-fg">
              {view === "month" ? formatMonthKey(day.slice(0, 7)) : `${formatBstDate(dhakaDayStart(days[0]))} – ${formatBstDate(dhakaDayStart(days[6]))}`}
            </span>
            <Link href={link(view, next)} className="btn-ghost btn-sm" aria-label="পরের">
              ›
            </Link>
            <Link href={link(view, today)} className="btn-ghost btn-sm">
              আজ
            </Link>
          </div>
        )}
      </div>

      {view === "month" && (
        <div className="overflow-x-auto">
          <div className="grid min-w-[640px] grid-cols-7 gap-px overflow-hidden rounded-2xl border border-fg/10 bg-fg/10">
            {headerOrder.map((wd) => (
              <div key={wd} className="bg-surface px-2 py-2 text-center text-xs font-semibold text-fg-3">
                {BN_WEEKDAYS_SHORT[wd]}
              </div>
            ))}
            {days.map((d) => {
              const inMonth = d.slice(0, 7) === day.slice(0, 7);
              const items = byDay.get(d) ?? [];
              return (
                <div key={d} className={`min-h-28 bg-canvas p-2 ${inMonth ? "" : "opacity-40"}`}>
                  <div className={`mb-1 text-xs font-display ${d === today ? "inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-400 font-bold text-ink-950" : "text-fg-3"}`}>
                    {toBengaliDigits(Number(d.slice(8)))}
                  </div>
                  <ul className="space-y-1">
                    {items.slice(0, 3).map((p) => (
                      <li key={p.id}>
                        <Link href={`/compose?id=${p.id}`} className="block truncate rounded-md bg-fg/5 px-1.5 py-1 text-[11px] text-fg hover:bg-fg/10" title={p.caption}>
                          <span className="mr-1 text-fg-3">{formatBstTime(p.published_at ?? p.scheduled_at!)}</span>
                          <StatusDot status={p.status} />
                          {p.caption || "ছবি"}
                        </Link>
                      </li>
                    ))}
                    {items.length > 3 && (
                      <li>
                        <Link href={link("week", d)} className="text-[11px] text-accent">
                          আরও {toBengaliDigits(items.length - 3)}টি
                        </Link>
                      </li>
                    )}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {view === "week" && (
        <div className="space-y-6">
          {days.map((d) => (
            <section key={d} aria-labelledby={`day-${d}`}>
              <h2 id={`day-${d}`} className={`mb-2 text-sm font-semibold ${d === today ? "text-accent" : "text-fg-3"}`}>
                {BN_WEEKDAYS_LONG[weekdayOfKey(d)]}, {formatBstDate(dhakaDayStart(d))}
              </h2>
              {(byDay.get(d) ?? []).length === 0 ? (
                <p className="text-sm text-fg-5">কোনো পোস্ট নেই</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {(byDay.get(d) ?? []).map((p) => (
                    <PostCard key={p.id} post={p} pageName={pageNames.get(p.social_account_id ?? "") ?? null} returnTo={returnTo} />
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {view === "list" && (
        <div className="space-y-8">
          <section aria-labelledby="upcoming-h">
            <h2 id="upcoming-h" className="mb-3 text-lg font-semibold text-fg">
              আসন্ন পোস্ট
            </h2>
            {upcoming.length === 0 ? (
              <p className="text-fg-4">কোনো আসন্ন পোস্ট নেই।</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {upcoming.map((p) => (
                  <PostCard key={p.id} post={p} pageName={pageNames.get(p.social_account_id ?? "") ?? null} returnTo={returnTo} />
                ))}
              </div>
            )}
          </section>
          <section aria-labelledby="others-h">
            <h2 id="others-h" className="mb-3 text-lg font-semibold text-fg">
              ড্রাফট, পাবলিশড ও অন্যান্য
            </h2>
            {others.length === 0 ? (
              <p className="text-fg-4">এখানে এখনো কিছু নেই।</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {others.map((p) => (
                  <PostCard key={p.id} post={p} pageName={pageNames.get(p.social_account_id ?? "") ?? null} returnTo={returnTo} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function StatusDot({ status }: { status: PostRow["status"] }) {
  const color =
    status === "scheduled" ? "bg-emerald-400" : status === "failed" ? "bg-rose-400" : status === "published" ? "bg-brand-400" : status === "cancelled" ? "bg-fg-5" : "bg-fg-3";
  return (
    <>
      <span className={`mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle ${color}`} aria-hidden="true" />
      <span className="sr-only">
        <StatusBadge status={status} />
      </span>
    </>
  );
}
