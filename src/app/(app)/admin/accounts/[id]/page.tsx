import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { adminDisconnectPageAction, checkAccountTokensAction, setSuspendedAction, setTokenLimitAction } from "../../actions";
import { Badge, IconChip, timeAgo, type ChipTone } from "../../ui";
import { CheckTokensForm } from "../../../pages/check-tokens-form";
import { Sparkline } from "@/components/charts";
import { SubmitButton } from "@/components/confirm-button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Icon, type IconName } from "@/components/icons";
import { MetaNotices } from "@/components/meta-notices";
import { PageAvatar } from "@/components/page-avatar";
import { TokenBar, formatReset, formatTokens } from "@/components/token-meter";
import { UserAvatar, userInitials } from "@/components/user-avatar";
import { DEFAULT_MONTHLY_TOKENS, getTokenBudget } from "@/lib/ai";
import { withBase } from "@/lib/base-path";
import { getAccount, requireAdmin, type AdminPage, type AuditRow } from "@/lib/data/admin";
import { formatBst, formatBstDate } from "@/lib/time";

export const metadata: Metadata = { title: "অ্যাকাউন্ট · অ্যাডমিন" };

const NOTICES: Record<string, { ok: boolean; text: string }> = {
  suspended: { ok: true, text: "অ্যাকাউন্টটি স্থগিত করা হয়েছে।" },
  restored: { ok: true, text: "অ্যাকাউন্টটি আবার চালু করা হয়েছে।" },
  limit_saved: { ok: true, text: "AI টোকেনের সীমা সেভ হয়েছে।" },
  disconnected: { ok: true, text: "পেজটি ডিসকানেক্ট করা হয়েছে।" },
  admin_protected: { ok: false, text: "অ্যাডমিন অ্যাকাউন্ট স্থগিত করা যায় না।" },
  bad_limit: { ok: false, text: "০ থেকে ১০,০০,০০,০০০ এর মধ্যে একটি সংখ্যা দিন (ইংরেজি অঙ্কে)।" },
  error: { ok: false, text: "কাজটি করা যায়নি। আবার চেষ্টা করুন।" },
};

const ACTIONS: Record<string, { text: string; icon: IconName; tone: ChipTone }> = {
  "page.connect": { text: "পেজ কানেক্ট", icon: "facebook", tone: "brand" },
  "page.disconnect": { text: "পেজ ডিসকানেক্ট", icon: "x", tone: "neutral" },
  "page.token_expired": { text: "পেজ টোকেনের মেয়াদ শেষ", icon: "alert", tone: "rose" },
  "post.publish": { text: "পোস্ট পাবলিশ", icon: "send", tone: "emerald" },
  "post.publish_failed": { text: "পোস্ট পাবলিশ ব্যর্থ", icon: "alert", tone: "rose" },
  "post.delete": { text: "পোস্ট মুছে ফেলা", icon: "trash", tone: "neutral" },
  "workspace.create": { text: "ওয়ার্কস্পেস তৈরি", icon: "plus", tone: "brand" },
  "workspace.delete": { text: "ওয়ার্কস্পেস মুছে ফেলা", icon: "trash", tone: "neutral" },
  "meta.deauthorize": { text: "Facebook থেকে অনুমতি বাতিল", icon: "facebook", tone: "rose" },
  "meta.data_deletion": { text: "Facebook ডেটা মুছে ফেলার অনুরোধ", icon: "trash", tone: "neutral" },
  "admin.suspend": { text: "অ্যাকাউন্ট স্থগিত", icon: "shield", tone: "rose" },
  "admin.restore": { text: "অ্যাকাউন্ট আবার চালু", icon: "shield", tone: "emerald" },
  "admin.token_limit": { text: "AI টোকেনের সীমা পরিবর্তন", icon: "spark", tone: "iris" },
};

const PROVIDERS: Record<string, string> = { email: "ইমেইল", facebook: "Facebook", google: "Google" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function AdminAccountPage({ params, searchParams }: Props) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [account, budget, query] = await Promise.all([getAccount(id), getTokenBudget(id), searchParams]);
  if (!account) notFound();
  const notice = typeof query.notice === "string" ? NOTICES[query.notice] : undefined;
  const pages = account.workspaces.flatMap((w) => w.pages);
  const broken = pages.filter((p) => p.token_status !== "active").length;

  return (
    <>
      <Link href="/admin" className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm text-fg-3 hover:text-fg">
        <Icon name="arrow-right" className="h-4 w-4 rotate-180" /> সব অ্যাকাউন্ট
      </Link>

      <header className="panel mb-6 overflow-hidden">
        <div className="flex min-w-0 items-center gap-4 p-5 sm:p-6">
          <UserAvatar url={account.avatarUrl} initials={userInitials(account.name)} className="h-14 w-14 text-lg sm:h-16 sm:w-16 sm:text-xl" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="min-w-0 text-xl font-bold break-words text-fg sm:text-2xl">{account.name}</h1>
              {account.suspended ? (
                <Badge tone="danger" icon="alert">
                  স্থগিত
                </Badge>
              ) : (
                <Badge tone="success" icon="check">
                  সক্রিয়
                </Badge>
              )}
              {account.isAdmin && (
                <Badge tone="accent" icon="shield">
                  অ্যাডমিন
                </Badge>
              )}
            </div>
            {account.email ? (
              <a href={`mailto:${account.email}`} className="mt-1 block text-sm break-all text-fg-3 hover:text-accent">
                {account.email}
              </a>
            ) : (
              <p className="mt-1 text-sm text-fg-3">ইমেইল নেই</p>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-px border-t border-fg/[0.07] bg-fg/[0.07] lg:grid-cols-4">
          <Fact label="Facebook পেজ" value={`${formatTokens(pages.length)}টি`} note={broken > 0 ? `${formatTokens(broken)}টিতে সমস্যা` : undefined} alert />
          <Fact label="শেষ লগইন" value={account.lastSignInAt ? timeAgo(account.lastSignInAt) : "কখনো নয়"} note={account.lastSignInAt ? formatBst(account.lastSignInAt) : undefined} />
          <Fact label="যোগ দিয়েছেন" value={formatBstDate(account.createdAt)} />
          <Fact label="লগইনের মাধ্যম" value={account.providers.map((p) => PROVIDERS[p] ?? p).join(", ") || "—"} />
        </dl>
      </header>

      <div aria-live="polite" className="mb-6 empty:hidden">
        {notice && (
          <p className={notice.ok ? "notice-success" : "notice-error"} role={notice.ok ? "status" : "alert"}>
            {notice.text}
          </p>
        )}
      </div>
      <MetaNotices params={query} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="pages-title" className="panel">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5">
              <h2 id="pages-title" className="text-lg font-semibold text-fg">
                Facebook পেজ
              </h2>
              {pages.length > 0 && <CheckTokensForm check={checkAccountTokensAction.bind(null, account.id)} />}
            </div>
            <div id="check-tokens-result" aria-live="polite" className="px-5 pb-5 empty:hidden" />
            {account.workspaces.length === 0 && <p className="border-t border-fg/[0.07] p-5 text-sm text-fg-3">এই অ্যাকাউন্টের নিজের কোনো ওয়ার্কস্পেস নেই।</p>}
            {account.workspaces.map((w) => (
              <div key={w.id} className="border-t border-fg/[0.07]">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-fg/[0.02] px-5 py-3">
                  <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-fg-2">
                    <Icon name="layers" className="h-4 w-4 shrink-0 text-fg-3" />
                    <span className="truncate">{w.name}</span>
                  </h3>
                  <a href={withBase(`/api/meta/connect?workspace=${w.id}`)} className="btn-ghost btn-sm">
                    <Icon name="plus" className="h-4 w-4" /> পেজ কানেক্ট করুন
                  </a>
                </div>
                {w.pages.length === 0 ? (
                  <p className="px-5 py-6 text-center text-sm text-fg-3">এখনো কোনো পেজ কানেক্ট করা হয়নি।</p>
                ) : (
                  <ul className="divide-y divide-fg/[0.06]">
                    {w.pages.map((p) => (
                      <PageRow key={p.id} page={p} accountId={account.id} />
                    ))}
                  </ul>
                )}
              </div>
            ))}
            <p className="border-t border-fg/[0.07] px-5 py-4 text-xs leading-relaxed text-fg-3">
              পেজ কানেক্ট করতে আপনার নিজের Facebook অ্যাকাউন্টে ওই পেজের অ্যাডমিন অনুমতি থাকতে হবে। না থাকলে গ্রাহককে নিজে কানেক্ট করতে বলুন।
            </p>
          </section>

          <section aria-labelledby="activity-title" className="panel p-5">
            <h2 id="activity-title" className="text-lg font-semibold text-fg">
              সাম্প্রতিক কার্যক্রম
            </h2>
            {account.activity.length === 0 ? (
              <p className="py-6 text-center text-sm text-fg-3">এখনো কোনো কার্যক্রম নেই।</p>
            ) : (
              <ol className="mt-4">
                {account.activity.map((row) => (
                  <ActivityItem key={row.id} row={row} />
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          <section aria-labelledby="tokens-title" className="panel p-5">
            <div className="flex items-center gap-3">
              <IconChip icon="spark" tone="iris" small />
              <h2 id="tokens-title" className="text-lg font-semibold text-fg">
                AI টোকেন
              </h2>
            </div>
            {budget.available ? (
              <>
                <div className="mt-4 flex items-end justify-between gap-3">
                  <div>
                    <p className="font-display text-3xl font-bold tracking-tight text-fg">{formatTokens(budget.used)}</p>
                    <p className="text-xs text-fg-3">এই মাসে ব্যবহৃত · সীমা {formatTokens(budget.limit)}</p>
                  </div>
                  <Sparkline values={budget.daily} tone="iris" label="গত ১৪ দিনে প্রতিদিন ব্যবহৃত টোকেন" />
                </div>
                <TokenBar used={budget.used} limit={budget.limit} className="mt-4" />
                <p className="mt-2 text-xs text-fg-3">{formatReset(budget.resetsAt)} আবার শূন্য থেকে শুরু হবে।</p>
              </>
            ) : (
              <p className="mt-3 text-sm text-danger">ব্যবহারের হিসাব আনা যায়নি।</p>
            )}
            <form action={setTokenLimitAction} className="mt-5 border-t border-fg/[0.07] pt-5">
              <input type="hidden" name="accountId" value={account.id} />
              <label htmlFor="limit" className="form-label">
                মাসিক সীমা
              </label>
              <div className="flex gap-2">
                <input
                  id="limit"
                  name="limit"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100_000_000}
                  step={1}
                  required
                  aria-describedby="limit-hint"
                  key={account.customTokenLimit ?? "default"}
                  defaultValue={account.customTokenLimit ?? DEFAULT_MONTHLY_TOKENS}
                  className="form-field min-w-0 py-2"
                />
                <SubmitButton className="btn-primary btn-sm shrink-0">সেভ করুন</SubmitButton>
              </div>
              <p id="limit-hint" className="mt-1.5 text-xs text-fg-3">
                ০ দিলে AI স্টুডিও বন্ধ থাকবে।
              </p>
            </form>
            {account.customTokenLimit !== null && (
              <form action={setTokenLimitAction} className="mt-3">
                <input type="hidden" name="accountId" value={account.id} />
                <input type="hidden" name="reset" value="1" />
                <SubmitButton className="btn-ghost btn-sm">ডিফল্ট সীমায় ফিরুন ({formatTokens(DEFAULT_MONTHLY_TOKENS)})</SubmitButton>
              </form>
            )}
          </section>

          {!account.isAdmin && (
            <section aria-labelledby="access-title" className={`panel p-5 ${account.suspended ? "" : "border-rose-400/25"}`}>
              <h2 id="access-title" className="text-lg font-semibold text-fg">
                অ্যাকাউন্টের অ্যাক্সেস
              </h2>
              <p className="mt-2 text-sm text-fg-3">
                {account.suspended ? "এই অ্যাকাউন্ট স্থগিত আছে, তাই Post Pilot ব্যবহার করা যাচ্ছে না।" : "স্থগিত করলে এই অ্যাকাউন্ট দিয়ে আর Post Pilot ব্যবহার করা যাবে না। ReachFlow ও BazarOS আগের মতো চলবে। পরে আবার চালু করতে পারবেন।"}
              </p>
              <form action={setSuspendedAction} className="mt-4">
                <input type="hidden" name="accountId" value={account.id} />
                <input type="hidden" name="suspend" value={account.suspended ? "0" : "1"} />
                {account.suspended ? (
                  <SubmitButton className="btn-primary btn-sm" pendingText="অপেক্ষা করুন…">
                    আবার চালু করুন
                  </SubmitButton>
                ) : (
                  <ConfirmDialog
                    className="btn-danger btn-sm"
                    title={`“${account.name}” স্থগিত করবেন?`}
                    points={["Post Pilot সঙ্গে সঙ্গে বন্ধ হয়ে যাবে।", "ReachFlow ও BazarOS আগের মতোই চলবে।", "আগে শিডিউল করা পোস্ট তবু পাবলিশ হবে।"]}
                    confirmLabel="হ্যাঁ, স্থগিত করুন"
                  >
                    অ্যাকাউন্ট স্থগিত করুন
                  </ConfirmDialog>
                )}
              </form>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function detail(row: AuditRow): string {
  const parts: string[] = [];
  if (row.action === "admin.token_limit") parts.push(typeof row.details.limit === "number" ? formatTokens(row.details.limit) : "ডিফল্ট");
  if (typeof row.details.page_name === "string") parts.push(row.details.page_name);
  if (row.details.by_admin === true) parts.push("অ্যাডমিন করেছেন");
  return parts.join(", ");
}

function Fact({ label, value, note, alert = false }: { label: string; value: string; note?: string; alert?: boolean }) {
  return (
    <div className="min-w-0 bg-surface px-5 py-4 sm:px-6">
      <dt className="text-xs text-fg-3">{label}</dt>
      <dd className="mt-1 font-semibold break-words text-fg">{value}</dd>
      {note && <dd className={`mt-0.5 text-xs ${alert ? "font-medium text-danger" : "text-fg-3"}`}>{note}</dd>}
    </div>
  );
}

function ActivityItem({ row }: { row: AuditRow }) {
  const action = ACTIONS[row.action] ?? { text: row.action, icon: "clock" as const, tone: "neutral" as const };
  const more = detail(row);
  return (
    <li className="group relative flex gap-3 pb-5 last:pb-0">
      <span className="absolute top-9 bottom-1 left-4 w-px bg-fg/10 group-last:hidden" aria-hidden="true" />
      <IconChip icon={action.icon} tone={action.tone} small />
      <div className="min-w-0 pt-1 text-sm">
        <p className="break-words text-fg-2">
          <span className="font-medium text-fg">{action.text}</span>
          {more && <> · {more}</>}
        </p>
        <time dateTime={row.created_at} className="text-xs text-fg-3">
          {formatBst(row.created_at)}
        </time>
      </div>
    </li>
  );
}

function PageRow({ page: p, accountId }: { page: AdminPage; accountId: string }) {
  const active = p.token_status === "active";
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-3 px-5 py-4">
      <div className="flex min-w-0 flex-[1_1_14rem] items-center gap-3">
        <span className="shrink-0">
          <PageAvatar name={p.page_name} url={p.page_picture_url} />
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium text-fg">{p.page_name}</p>
          <p className="text-xs text-fg-3" title={p.token_checked_at ? formatBst(p.token_checked_at) : undefined}>
            {p.token_checked_at ? `যাচাই করা হয়েছে ${timeAgo(p.token_checked_at)}` : "এখনো যাচাই করা হয়নি"}
          </p>
        </div>
      </div>
      <div className="flex flex-1 items-center justify-between gap-3 sm:flex-none">
        {active ? (
          <Badge tone="success" icon="check">
            সংযোগ ঠিক আছে
          </Badge>
        ) : (
          <Badge tone="danger" icon="alert">
            আবার কানেক্ট করুন
          </Badge>
        )}
        <form action={adminDisconnectPageAction}>
          <input type="hidden" name="accountId" value={accountId} />
          <input type="hidden" name="pageId" value={p.id} />
          <ConfirmDialog
            className="btn-ghost btn-sm"
            title={`“${p.page_name}” ডিসকানেক্ট করবেন?`}
            points={["এই পেজের টোকেন মুছে যাবে।", "শিডিউল করা ও পুরোনো সব পোস্ট Post Pilot থেকে মুছে যাবে।", "এটি ফেরানো যাবে না।"]}
            confirmLabel="হ্যাঁ, ডিসকানেক্ট করুন"
          >
            ডিসকানেক্ট
          </ConfirmDialog>
        </form>
      </div>
    </li>
  );
}
