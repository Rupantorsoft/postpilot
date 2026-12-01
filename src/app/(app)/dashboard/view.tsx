import Link from "next/link";
import { BarChart, Donut, Sparkline, type Slice, type Tone } from "@/components/charts";
import { Icon, type IconName } from "@/components/icons";
import { PageAvatar } from "@/components/page-avatar";
import { StatusBadge, STATUS_LABELS } from "@/components/status-badge";
import type { ConnectedPage } from "@/lib/data/pages";
import type { PostRow, PostStatus } from "@/lib/posts";
import { addDaysToKey, dhakaDayKey, formatBst, formatBstTime, toBengaliDigits } from "@/lib/time";

const SHORT_DATE = new Intl.DateTimeFormat("bn-BD", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
const HOUR = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Dhaka" });

function greeting(now: Date) {
  const h = Number(HOUR.format(now));
  if (h >= 5 && h < 12) return "সুপ্রভাত";
  if (h >= 12 && h < 16) return "শুভ দুপুর";
  if (h >= 16 && h < 18) return "শুভ বিকেল";
  if (h >= 18 && h < 21) return "শুভ সন্ধ্যা";
  return "শুভ রাত্রি";
}

/** Count of rows per Dhaka day for the given day keys. */
function perDay(days: string[], dates: Array<string | null>) {
  const counts = new Map(days.map((d) => [d, 0]));
  for (const iso of dates) {
    if (!iso) continue;
    const k = dhakaDayKey(new Date(iso));
    if (counts.has(k)) counts.set(k, counts.get(k)! + 1);
  }
  return days.map((d) => counts.get(d)!);
}

function range(start: string, length: number) {
  return Array.from({ length }, (_, i) => addDaysToKey(start, i));
}

const SLICE_COLORS: Record<string, string> = {
  scheduled: "var(--color-emerald-400)",
  published: "var(--color-brand-400)",
  draft: "var(--color-iris-400)",
  failed: "var(--color-rose-400)",
  other: "var(--color-fg-5)",
};

const ACTIVITY: Record<PostStatus, { icon: IconName; text: string; tone: string }> = {
  published: { icon: "arrow-up", text: "পাবলিশ হয়েছে", tone: "text-success bg-emerald-400/10 border-emerald-400/20" },
  scheduled: { icon: "clock", text: "শিডিউল করা হয়েছে", tone: "text-accent bg-brand-400/10 border-brand-400/20" },
  approved: { icon: "check", text: "অনুমোদিত", tone: "text-accent bg-brand-400/10 border-brand-400/20" },
  publishing: { icon: "send", text: "পাবলিশ হচ্ছে", tone: "text-warning bg-amber-400/10 border-amber-400/20" },
  draft: { icon: "file", text: "ড্রাফট সেভ হয়েছে", tone: "text-accent-2 bg-iris-400/10 border-iris-400/20" },
  failed: { icon: "alert", text: "পাবলিশ ব্যর্থ", tone: "text-danger bg-rose-500/10 border-rose-400/20" },
  cancelled: { icon: "x", text: "বাতিল করা হয়েছে", tone: "text-fg-3 bg-fg/[0.04] border-fg/10" },
};

function StatCard({
  label,
  value,
  icon,
  tone,
  spark,
  sparkLabel,
  foot,
}: {
  label: string;
  value: number;
  icon: IconName;
  tone: Tone;
  spark: number[];
  sparkLabel: string;
  foot: React.ReactNode;
}) {
  const chip: Record<Tone, string> = {
    brand: "text-accent border-brand-400/20 bg-brand-400/10",
    emerald: "text-success border-emerald-400/20 bg-emerald-400/10",
    iris: "text-accent-2 border-iris-400/20 bg-iris-400/10",
    rose: "text-danger border-rose-400/20 bg-rose-500/10",
  };
  return (
    <div className="panel flex flex-col gap-4 p-5">
      <div className="flex items-center gap-3">
        <span className={`icon-chip ${chip[tone]}`}>
          <Icon name={icon} className="h-5 w-5" />
        </span>
        <dt className="text-sm text-fg-3">{label}</dt>
      </div>
      <div className="flex items-end justify-between gap-3">
        <dd className="font-display text-3xl font-bold tracking-tight text-fg">{toBengaliDigits(value)}</dd>
        <Sparkline values={spark} tone={tone} label={sparkLabel} />
      </div>
      <div className="text-xs text-fg-4">{foot}</div>
    </div>
  );
}

function Trend({ current, previous }: { current: number; previous: number }) {
  if (current === 0 && previous === 0) return <span>গত ৩০ দিনে কোনো পোস্ট নেই</span>;
  if (previous === 0) return <span className="font-semibold text-success">নতুন · আগের ৩০ দিনে ০</span>;
  const pct = Math.round(((current - previous) / previous) * 100);
  const up = pct >= 0;
  return (
    <span className="inline-flex items-center gap-1">
      <span className={`inline-flex items-center gap-0.5 font-semibold ${up ? "text-success" : "text-danger"}`}>
        <Icon name={up ? "arrow-up" : "arrow-down"} className="h-3.5 w-3.5" />
        {toBengaliDigits(Math.abs(pct))}%
      </span>
      আগের ৩০ দিনের তুলনায়
    </span>
  );
}

export type AiUsageRow = { created_at: string; input_tokens: number; output_tokens: number; total_tokens: number };

const NUM = new Intl.NumberFormat("bn-BD");
const MONTH = new Intl.DateTimeFormat("bn-BD", { month: "long", timeZone: "Asia/Dhaka" });

/** AI token usage for this workspace: this BST month, plus a 14-day rhythm. */
function AiUsageCard({ rows, now, last14 }: { rows: AiUsageRow[] | null; now: Date; last14: string[] }) {
  const monthKey = dhakaDayKey(now).slice(0, 7);
  const month = (rows ?? []).filter((r) => dhakaDayKey(new Date(r.created_at)).startsWith(monthKey));
  const sum = (k: keyof Omit<AiUsageRow, "created_at">) => month.reduce((a, r) => a + r[k], 0);
  const total = sum("total_tokens");
  const input = sum("input_tokens");
  const output = sum("output_tokens");
  const daily = last14.map((d) => (rows ?? []).filter((r) => dhakaDayKey(new Date(r.created_at)) === d).reduce((a, r) => a + r.total_tokens, 0));
  const inPct = total ? Math.round((input / Math.max(1, input + output)) * 100) : 0;

  return (
    <section className="panel p-5 sm:p-6" aria-labelledby="ai-usage-heading">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 id="ai-usage-heading" className="card-title mb-0.5">
            AI ব্যবহার
          </h2>
          <p className="card-subtitle">{MONTH.format(now)} মাস · টোকেন</p>
        </div>
        <span className="icon-chip h-9 w-9 border-iris-400/20 bg-iris-400/10 text-accent-2">
          <Icon name="spark" className="h-4 w-4" />
        </span>
      </div>
      {rows === null ? (
        <p className="text-sm text-fg-4">ব্যবহারের হিসাব শীঘ্রই চালু হবে।</p>
      ) : (
        <>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="font-display text-3xl font-bold tracking-tight text-fg">{NUM.format(total)}</p>
              <p className="text-xs text-fg-4">{NUM.format(month.length)}টি AI অনুরোধ</p>
            </div>
            <Sparkline values={daily} tone="iris" label="গত ১৪ দিনে প্রতিদিন ব্যবহৃত টোকেন" />
          </div>
          {total > 0 ? (
            <>
              <div className="mt-4 flex h-1.5 overflow-hidden rounded-full bg-fg/[0.06]" aria-hidden="true">
                <span className="bg-brand-400" style={{ width: `${inPct}%` }} />
                <span className="bg-iris-400" style={{ width: `${100 - inPct}%` }} />
              </div>
              <dl className="mt-2.5 flex justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-brand-400" />
                  <dt className="text-fg-4">ইনপুট</dt>
                  <dd className="font-medium text-fg-2">{NUM.format(input)}</dd>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-iris-400" />
                  <dt className="text-fg-4">আউটপুট</dt>
                  <dd className="font-medium text-fg-2">{NUM.format(output)}</dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="mt-3 text-xs text-fg-4">
              এই মাসে এখনো AI ব্যবহার হয়নি।{" "}
              <Link href="/studio" className="font-semibold text-accent hover:underline">
                AI স্টুডিও খুলুন →
              </Link>
            </p>
          )}
        </>
      )}
    </section>
  );
}

type Step = { title: string; body: string; done: boolean; cta: { label: string; href: string; external?: boolean } };

/** Getting-started checklist. Hidden once everything is done. */
function SetupSteps({ steps }: { steps: Step[] }) {
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  const next = steps.findIndex((s) => !s.done);
  return (
    <section className="panel mb-6 p-5 sm:p-6" aria-labelledby="setup-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="setup-heading" className="card-title mb-0.5">
            শুরু করার ধাপ
          </h2>
          <p className="card-subtitle">
            {toBengaliDigits(done)}/{toBengaliDigits(steps.length)} সম্পন্ন — কয়েক মিনিটেই প্রস্তুত
          </p>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-fg/[0.06] sm:w-48" aria-hidden="true">
          <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-iris-400 transition-all" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
      </div>
      <ol className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {steps.map((s, i) => {
          const current = i === next;
          return (
            <li
              key={s.title}
              className={`flex flex-col rounded-xl border p-4 transition ${
                current ? "border-brand-400/30 bg-brand-400/[0.05]" : "border-fg/[0.06] bg-fg/[0.015]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    s.done ? "bg-emerald-400 text-ink-950" : current ? "bg-brand-400 text-ink-950" : "border border-fg/15 text-fg-4"
                  }`}
                  aria-hidden="true"
                >
                  {s.done ? <Icon name="check" className="h-3.5 w-3.5" /> : toBengaliDigits(i + 1)}
                </span>
                <span className={`text-sm font-semibold ${s.done ? "text-fg-3 line-through decoration-fg-5" : "text-fg"}`}>{s.title}</span>
                <span className="sr-only">{s.done ? "(সম্পন্ন)" : "(বাকি)"}</span>
              </span>
              <p className="mt-2 flex-1 text-xs leading-5 text-fg-4">{s.body}</p>
              {!s.done &&
                (s.cta.external ? (
                  <a href={s.cta.href} className={`mt-3 self-start ${current ? "btn-primary btn-sm rounded-lg" : "text-xs font-semibold text-accent hover:underline"}`}>
                    {s.cta.label}
                  </a>
                ) : (
                  <Link href={s.cta.href} className={`mt-3 self-start ${current ? "btn-primary btn-sm rounded-lg" : "text-xs font-semibold text-accent hover:underline"}`}>
                    {s.cta.label}
                  </Link>
                ))}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function DashboardView({
  fullName,
  workspaceName,
  pages,
  posts,
  aiUsage = null,
  now,
}: {
  fullName: string;
  workspaceName: string;
  pages: ConnectedPage[];
  posts: PostRow[];
  aiUsage?: AiUsageRow[] | null;
  now: Date;
}) {
  const pageById = new Map(pages.map((p) => [p.id, p]));
  const today = dhakaDayKey(now);
  const last14 = range(addDaysToKey(today, -13), 14);
  const next14 = range(today, 14);
  const last30 = range(addDaysToKey(today, -29), 30);
  const cutoff30 = now.getTime() - 30 * 864e5;
  const cutoff60 = now.getTime() - 60 * 864e5;

  const upcoming = posts
    .filter((p) => (p.status === "scheduled" || p.status === "publishing") && p.scheduled_at)
    .sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!));
  const published = posts.filter((p) => p.status === "published" && p.published_at);
  const published30 = published.filter((p) => Date.parse(p.published_at!) >= cutoff30).length;
  const publishedPrev30 = published.filter((p) => {
    const t = Date.parse(p.published_at!);
    return t >= cutoff60 && t < cutoff30;
  }).length;
  const drafts = posts.filter((p) => p.status === "draft");
  const failed = posts.filter((p) => p.status === "failed");

  const count = (s: PostStatus) => posts.filter((p) => p.status === s).length;
  const slices: Slice[] = [
    { label: STATUS_LABELS.scheduled, value: count("scheduled"), color: SLICE_COLORS.scheduled },
    { label: STATUS_LABELS.published, value: count("published"), color: SLICE_COLORS.published },
    { label: STATUS_LABELS.draft, value: count("draft"), color: SLICE_COLORS.draft },
    { label: STATUS_LABELS.failed, value: count("failed"), color: SLICE_COLORS.failed },
    { label: "অন্যান্য", value: count("approved") + count("publishing") + count("cancelled"), color: SLICE_COLORS.other },
  ];

  const chartLabels = last30.map((d, i) => (i % 7 === 0 || i === 29 ? SHORT_DATE.format(new Date(`${d}T06:00:00Z`)) : ""));
  const publishedSeries = perDay(last30, published.map((p) => p.published_at));
  const createdSeries = perDay(last30, posts.map((p) => p.created_at));
  const activity = posts.slice(0, 6);
  const expired = pages.filter((p) => p.token_status !== "active");
  const steps: Step[] = [
    { title: "ওয়ার্কস্পেস তৈরি", body: "আপনার ব্র্যান্ডের জন্য আলাদা জায়গা — প্রস্তুত।", done: true, cta: { label: "ওয়ার্কস্পেস", href: "/workspaces" } },
    {
      title: "Facebook পেজ কানেক্ট",
      body: "অফিসিয়াল Meta API দিয়ে এক ক্লিকে কানেক্ট করুন।",
      done: pages.length > 0,
      cta: { label: "পেজ কানেক্ট করুন", href: "/api/meta/connect", external: true },
    },
    {
      title: "প্রথম পোস্ট লিখুন",
      body: "AI স্টুডিওতে বলুন কী চান — ড্রাফট তৈরি হয়ে যাবে।",
      done: posts.length > 0,
      cta: { label: "AI স্টুডিও খুলুন", href: "/studio" },
    },
    {
      title: "পোস্ট শিডিউল করুন",
      body: "সময় ঠিক করুন — বাকিটা Post Pilot নিজেই পাবলিশ করবে।",
      done: posts.some((p) => p.status === "scheduled" || p.status === "published" || p.status === "publishing"),
      cta: { label: "শিডিউল করুন", href: "/calendar?view=list" },
    },
  ];
  const firstName = fullName.replace(/^(md|mohammad|mohammed)\.?\s+/i, "").split(/\s+/)[0] || fullName;

  return (
    <>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-fg-3">
            {greeting(now)}, {firstName} 👋
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">ওভারভিউ</h1>
          <p className="mt-2 text-fg-4">
            <span className="font-medium text-fg-2">{workspaceName}</span> — পোস্টিং এক নজরে।
          </p>
        </div>
        <span className="chip self-start sm:self-auto">
          <Icon name="calendar" className="h-4 w-4 text-fg-4" /> গত ৩০ দিন
        </span>
      </div>

      {expired.length > 0 && (
        <div className="notice-error mb-6 flex flex-wrap items-center justify-between gap-3" role="alert">
          <span className="flex items-center gap-2">
            <Icon name="alert" className="h-4 w-4 shrink-0" />
            {expired.map((p) => p.page_name).join(", ")} — Facebook অনুমতির মেয়াদ শেষ। শিডিউল করা পোস্ট পাবলিশ হবে না।
          </span>
          <a href="/api/meta/connect" className="btn-danger btn-sm">
            আবার কানেক্ট করুন
          </a>
        </div>
      )}
      <SetupSteps steps={steps} />

      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="আসন্ন পোস্ট"
          value={upcoming.length}
          icon="clock"
          tone="brand"
          spark={perDay(next14, upcoming.map((p) => p.scheduled_at))}
          sparkLabel="আগামী ১৪ দিনে প্রতিদিনের শিডিউলড পোস্ট"
          foot={upcoming[0] ? <>পরের পোস্ট: {formatBst(upcoming[0].scheduled_at!)}</> : "কোনো পোস্ট শিডিউল করা নেই"}
        />
        <StatCard
          label="পাবলিশড (৩০ দিন)"
          value={published30}
          icon="send"
          tone="emerald"
          spark={perDay(last14, published.map((p) => p.published_at))}
          sparkLabel="গত ১৪ দিনে প্রতিদিন পাবলিশড পোস্ট"
          foot={<Trend current={published30} previous={publishedPrev30} />}
        />
        <StatCard
          label="ড্রাফট"
          value={drafts.length}
          icon="file"
          tone="iris"
          spark={perDay(last14, drafts.map((p) => p.created_at))}
          sparkLabel="গত ১৪ দিনে প্রতিদিন তৈরি ড্রাফট"
          foot={drafts.length ? "শিডিউলের অপেক্ষায়" : "কোনো ড্রাফট নেই"}
        />
        <StatCard
          label="ব্যর্থ"
          value={failed.length}
          icon="alert"
          tone="rose"
          spark={perDay(last14, failed.map((p) => p.updated_at))}
          sparkLabel="গত ১৪ দিনে প্রতিদিন ব্যর্থ পোস্ট"
          foot={
            failed.length ? (
              <Link href="/calendar?view=list" className="font-semibold text-danger hover:text-danger">
                দেখে আবার শিডিউল করুন →
              </Link>
            ) : (
              "সব ঠিক আছে"
            )
          }
        />
      </dl>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <section className="panel p-5 sm:p-6 xl:col-span-2" aria-labelledby="activity-chart">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="activity-chart" className="card-title mb-0.5">
                পোস্টিং অ্যাক্টিভিটি
              </h2>
              <p className="card-subtitle">গত ৩০ দিন, প্রতিদিন</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-fg-3">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-brand-400" /> পাবলিশড
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-iris-400" /> তৈরি করা
              </span>
            </div>
          </div>
          <div className="relative mt-4">
            <BarChart
              title="গত ৩০ দিনে প্রতিদিন পাবলিশড ও তৈরি করা পোস্ট"
              labels={chartLabels}
              series={[
                { label: "তৈরি করা", tone: "iris", values: createdSeries },
                { label: "পাবলিশড", tone: "brand", values: publishedSeries },
              ]}
            />
            {posts.length === 0 && (
              <p className="absolute inset-0 flex items-center justify-center text-sm text-fg-4">প্রথম পোস্ট তৈরি করলে এখানে গ্রাফ দেখা যাবে</p>
            )}
          </div>
        </section>

        <section className="panel p-5 sm:p-6" aria-labelledby="status-chart">
          <h2 id="status-chart" className="card-title mb-0.5">
            পোস্টের অবস্থা
          </h2>
          <p className="card-subtitle">সব পোস্ট</p>
          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row xl:flex-col 2xl:flex-row">
            <Donut slices={slices} centerValue={toBengaliDigits(posts.length)} centerLabel="মোট পোস্ট" />
            <ul className="w-full space-y-2.5 text-sm">
              {slices.map((s) => (
                <li key={s.label} className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                  <span className="flex-1 text-fg-3">{s.label}</span>
                  <span className="font-display font-semibold text-fg">{toBengaliDigits(s.value)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <section className="panel p-5 sm:p-6 xl:col-span-2" aria-labelledby="upcoming-heading">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="upcoming-heading" className="card-title mb-0">
              আসন্ন পোস্ট
            </h2>
            <Link href="/calendar?view=list" className="text-sm font-medium text-accent hover:text-accent">
              সব দেখুন
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <div className="rounded-xl border border-dashed border-fg/10 px-6 py-10 text-center">
              <p className="text-fg-2">এখনো কোনো পোস্ট শিডিউল করা নেই।</p>
              <Link href="/compose" className="btn-primary btn-sm mt-4 rounded-xl">
                <Icon name="plus" className="h-4 w-4" /> প্রথম পোস্ট শিডিউল করুন
              </Link>
            </div>
          ) : (
            <div className="-mx-2 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="text-xs text-fg-4">
                    <th className="px-2 pb-3 font-medium">পোস্ট</th>
                    <th className="px-2 pb-3 font-medium">পেজ</th>
                    <th className="px-2 pb-3 font-medium">সময় (BST)</th>
                    <th className="px-2 pb-3 font-medium">অবস্থা</th>
                    <th className="px-2 pb-3">
                      <span className="sr-only">কাজ</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fg/[0.05]">
                  {upcoming.slice(0, 5).map((p) => (
                    <tr key={p.id} className="transition hover:bg-fg/[0.02]">
                      <td className="max-w-64 px-2 py-3">
                        <span className="flex items-center gap-2">
                          {p.media?.length > 0 && <Icon name="image" className="h-4 w-4 shrink-0 text-fg-4" />}
                          <span className="truncate text-fg" dir="auto">
                            {p.caption || "ছবি পোস্ট"}
                          </span>
                        </span>
                      </td>
                      <td className="max-w-40 truncate px-2 py-3 whitespace-nowrap text-fg-3">{pageById.get(p.social_account_id ?? "")?.page_name ?? "—"}</td>
                      <td className="px-2 py-3 whitespace-nowrap text-fg-3">{formatBst(p.scheduled_at!).replace(" BST", "")}</td>
                      <td className="px-2 py-3">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="px-2 py-3 text-right">
                        {p.status !== "publishing" && (
                          <Link href={`/compose?id=${p.id}`} className="text-sm text-fg-3 hover:text-fg">
                            এডিট
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="grid gap-4">
          <AiUsageCard rows={aiUsage} now={now} last14={last14} />
          <section className="panel p-5 sm:p-6" aria-labelledby="pages-heading">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="pages-heading" className="card-title mb-0">
                কানেক্টেড পেজ
              </h2>
              <Link href="/pages" className="text-sm font-medium text-accent hover:text-accent">
                ম্যানেজ
              </Link>
            </div>
            {pages.length === 0 ? (
              <p className="text-sm text-fg-4">কোনো পেজ কানেক্ট করা নেই।</p>
            ) : (
              <ul className="space-y-3">
                {pages.slice(0, 4).map((p) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <PageAvatar name={p.page_name} url={p.page_picture_url} size={36} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{p.page_name}</span>
                    {p.token_status === "active" ? (
                      <span className="flex items-center gap-1.5 text-xs text-success">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> সক্রিয়
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-xs text-danger">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-400" /> মেয়াদ শেষ
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel p-5 sm:p-6" aria-labelledby="recent-heading">
            <h2 id="recent-heading" className="card-title mb-4">
              সাম্প্রতিক কার্যকলাপ
            </h2>
            {activity.length === 0 ? (
              <p className="text-sm text-fg-4">এখনো কিছু হয়নি।</p>
            ) : (
              <ul className="space-y-4">
                {activity.map((p) => {
                  const a = ACTIVITY[p.status];
                  return (
                    <li key={p.id} className="flex items-start gap-3">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${a.tone}`}>
                        <Icon name={a.icon} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-fg" dir="auto">
                          {p.caption || "ছবি পোস্ট"}
                        </p>
                        <p className="text-xs text-fg-4">
                          {a.text} · {dhakaDayKey(new Date(p.updated_at)) === today ? `আজ ${formatBstTime(p.updated_at)}` : `${SHORT_DATE.format(new Date(p.updated_at))}, ${formatBstTime(p.updated_at)}`}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
