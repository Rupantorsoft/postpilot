import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { adminDisconnectPageAction, checkAccountTokensAction, setSuspendedAction, setTokenLimitAction } from "../../actions";
import { CheckTokensForm } from "../../../pages/check-tokens-form";
import { ConfirmButton, SubmitButton } from "@/components/confirm-button";
import { Icon } from "@/components/icons";
import { MetaNotices } from "@/components/meta-notices";
import { PageAvatar } from "@/components/page-avatar";
import { TokenBar, formatReset, formatTokens } from "@/components/token-meter";
import { UserAvatar, userInitials } from "@/components/user-avatar";
import { DEFAULT_MONTHLY_TOKENS, getTokenBudget } from "@/lib/ai";
import { withBase } from "@/lib/base-path";
import { getAccount, requireAdmin, type AdminPage, type AuditRow } from "@/lib/data/admin";
import { formatBst } from "@/lib/time";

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

const ACTIONS: Record<string, string> = {
  "page.connect": "পেজ কানেক্ট",
  "page.disconnect": "পেজ ডিসকানেক্ট",
  "page.token_expired": "পেজ টোকেনের মেয়াদ শেষ",
  "post.publish": "পোস্ট পাবলিশ",
  "post.publish_failed": "পোস্ট পাবলিশ ব্যর্থ",
  "post.delete": "পোস্ট মুছে ফেলা",
  "workspace.create": "ওয়ার্কস্পেস তৈরি",
  "workspace.delete": "ওয়ার্কস্পেস মুছে ফেলা",
  "meta.deauthorize": "Facebook থেকে অনুমতি বাতিল",
  "meta.data_deletion": "Facebook ডেটা মুছে ফেলার অনুরোধ",
  "admin.suspend": "অ্যাকাউন্ট স্থগিত",
  "admin.restore": "অ্যাকাউন্ট আবার চালু",
  "admin.token_limit": "AI টোকেনের সীমা পরিবর্তন",
};

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function AdminAccountPage({ params, searchParams }: Props) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [account, budget, query] = await Promise.all([getAccount(id), getTokenBudget(id), searchParams]);
  if (!account) notFound();
  const notice = typeof query.notice === "string" ? NOTICES[query.notice] : undefined;
  const pageCount = account.workspaces.reduce((n, w) => n + w.pages.length, 0);

  return (
    <>
      <Link href="/admin" className="mb-4 inline-block text-sm text-fg-3 hover:text-fg">
        ← সব অ্যাকাউন্ট
      </Link>

      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <UserAvatar url={account.avatarUrl} initials={userInitials(account.name)} className="h-14 w-14 text-lg" />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold text-fg">{account.name}</h1>
            <p className="truncate text-fg-4">{account.email || "ইমেইল নেই"}</p>
            <p className={`mt-1 text-sm ${account.suspended ? "text-danger" : "text-success"}`}>
              {account.suspended ? "স্থগিত" : account.isAdmin ? "সক্রিয় · অ্যাডমিন" : "সক্রিয়"}
            </p>
          </div>
        </div>
        {!account.isAdmin && (
          <form action={setSuspendedAction}>
            <input type="hidden" name="accountId" value={account.id} />
            <input type="hidden" name="suspend" value={account.suspended ? "0" : "1"} />
            {account.suspended ? (
              <SubmitButton className="btn-primary btn-sm" pendingText="অপেক্ষা করুন…">
                আবার চালু করুন
              </SubmitButton>
            ) : (
              <ConfirmButton
                className="btn-danger btn-sm"
                message={`"${account.name}" স্থগিত করবেন? নতুন করে লগইন করা যাবে না। এখন লগইন করা থাকলে সর্বোচ্চ ১ ঘণ্টার মধ্যে বের হয়ে যাবে। আগে শিডিউল করা পোস্ট তবু পাবলিশ হবে।`}
              >
                অ্যাকাউন্ট স্থগিত করুন
              </ConfirmButton>
            )}
          </form>
        )}
      </header>

      <div aria-live="polite" className="mb-6 empty:hidden">
        {notice && (
          <p className={notice.ok ? "notice-success" : "notice-error"} role={notice.ok ? "status" : "alert"}>
            {notice.text}
          </p>
        )}
      </div>
      <MetaNotices params={query} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="pages-title">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="pages-title" className="text-lg font-semibold text-fg">
              Facebook পেজ
            </h2>
            {pageCount > 0 && <CheckTokensForm check={checkAccountTokensAction.bind(null, account.id)} />}
          </div>
          <div id="check-tokens-result" aria-live="polite" className="mb-4 empty:hidden" />
          {account.workspaces.length === 0 && <p className="card text-fg-3">এই অ্যাকাউন্টের নিজের কোনো ওয়ার্কস্পেস নেই।</p>}
          <ul className="space-y-4">
            {account.workspaces.map((w) => (
              <li key={w.id} className="panel p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-semibold text-fg">{w.name}</h3>
                  <a href={withBase(`/api/meta/connect?workspace=${w.id}`)} className="btn-ghost btn-sm">
                    <Icon name="facebook" className="h-4 w-4" /> পেজ কানেক্ট করুন
                  </a>
                </div>
                {w.pages.length === 0 ? (
                  <p className="mt-3 text-sm text-fg-4">এখনো কোনো পেজ কানেক্ট করা হয়নি।</p>
                ) : (
                  <ul className="mt-4 divide-y divide-fg/[0.06] border-t border-fg/[0.06]">
                    {w.pages.map((p) => (
                      <PageRow key={p.id} page={p} accountId={account.id} />
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          <p className="form-hint mt-3">
            পেজ কানেক্ট করতে আপনার নিজের Facebook অ্যাকাউন্টে ওই পেজের অ্যাডমিন অনুমতি থাকতে হবে। না থাকলে গ্রাহককে নিজে কানেক্ট করতে বলুন।
          </p>
        </section>

        <div className="space-y-6">
          <section aria-labelledby="tokens-title" className="panel p-5">
            <h2 id="tokens-title" className="font-semibold text-fg">
              AI টোকেন
            </h2>
            {budget.available ? (
              <>
                <p className="mt-3 text-sm text-fg-2">
                  {formatTokens(budget.used)} / {formatTokens(budget.limit)} ব্যবহৃত
                </p>
                <TokenBar used={budget.used} limit={budget.limit} className="mt-2" />
                <p className="form-hint">{formatReset(budget.resetsAt)} আবার শূন্য থেকে শুরু হবে।</p>
              </>
            ) : (
              <p className="mt-3 text-sm text-danger">ব্যবহারের হিসাব আনা যায়নি।</p>
            )}
            <form action={setTokenLimitAction} className="mt-5">
              <input type="hidden" name="accountId" value={account.id} />
              <label htmlFor="limit" className="form-label">
                মাসিক সীমা
              </label>
              <input
                id="limit"
                name="limit"
                type="number"
                inputMode="numeric"
                min={0}
                max={100_000_000}
                step={1}
                required
                key={account.customTokenLimit ?? "default"}
                defaultValue={account.customTokenLimit ?? DEFAULT_MONTHLY_TOKENS}
                className="form-field"
              />
              <p className="form-hint">০ দিলে AI স্টুডিও বন্ধ থাকবে।</p>
              <SubmitButton className="btn-primary btn-sm mt-3">সীমা সেভ করুন</SubmitButton>
            </form>
            {account.customTokenLimit !== null && (
              <form action={setTokenLimitAction} className="mt-2">
                <input type="hidden" name="accountId" value={account.id} />
                <input type="hidden" name="reset" value="1" />
                <SubmitButton className="btn-ghost btn-sm">ডিফল্ট সীমায় ফিরুন ({formatTokens(DEFAULT_MONTHLY_TOKENS)})</SubmitButton>
              </form>
            )}
          </section>

          <section aria-labelledby="info-title" className="panel p-5 text-sm">
            <h2 id="info-title" className="text-base font-semibold text-fg">
              অ্যাকাউন্টের তথ্য
            </h2>
            <dl className="mt-3 space-y-3">
              <Info label="যোগ দিয়েছেন" value={formatBst(account.createdAt)} />
              <Info label="শেষ লগইন" value={account.lastSignInAt ? formatBst(account.lastSignInAt) : "এখনো লগইন করেননি"} />
              <Info label="লগইনের মাধ্যম" value={account.providers.map((p) => (p === "email" ? "ইমেইল" : p === "facebook" ? "Facebook" : p)).join(", ") || "—"} />
            </dl>
          </section>

          <section aria-labelledby="activity-title" className="panel p-5 text-sm">
            <h2 id="activity-title" className="text-base font-semibold text-fg">
              সাম্প্রতিক কার্যক্রম
            </h2>
            {account.activity.length === 0 ? (
              <p className="mt-3 text-fg-4">এখনো কোনো কার্যক্রম নেই।</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {account.activity.map((row) => (
                  <li key={row.id}>
                    <p className="text-fg-2">
                      {ACTIONS[row.action] ?? row.action}
                      {detail(row)}
                    </p>
                    <p className="text-xs text-fg-4">{formatBst(row.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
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
  return parts.length ? `: ${parts.join(", ")}` : "";
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-fg-4">{label}</dt>
      <dd className="text-fg-2">{value}</dd>
    </div>
  );
}

function PageRow({ page: p, accountId }: { page: AdminPage; accountId: string }) {
  return (
    <li className="flex items-center gap-3 py-3 last:pb-0">
      <PageAvatar name={p.page_name} url={p.page_picture_url} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-fg">{p.page_name}</p>
        <p className={`text-sm ${p.token_status === "active" ? "text-success" : "text-danger"}`}>
          {p.token_status === "active" ? "টোকেন সক্রিয়" : "মেয়াদ শেষ, আবার কানেক্ট করুন"}
        </p>
        {p.token_checked_at && <p className="text-xs text-fg-4">শেষ যাচাই: {formatBst(p.token_checked_at)}</p>}
      </div>
      <form action={adminDisconnectPageAction}>
        <input type="hidden" name="accountId" value={accountId} />
        <input type="hidden" name="pageId" value={p.id} />
        <ConfirmButton className="btn-ghost btn-sm" message={`"${p.page_name}" ডিসকানেক্ট করবেন? এই পেজের টোকেন, শিডিউল করা ও পুরোনো সব পোস্ট মুছে যাবে।`}>
          ডিসকানেক্ট
        </ConfirmButton>
      </form>
    </li>
  );
}
