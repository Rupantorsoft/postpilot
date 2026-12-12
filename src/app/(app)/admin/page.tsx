import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { TokenBar, formatTokens } from "@/components/token-meter";
import { UserAvatar, userInitials } from "@/components/user-avatar";
import { listAccounts, requireAdmin, type AccountFilter, type AdminAccount } from "@/lib/data/admin";
import { formatBstDate } from "@/lib/time";

export const metadata: Metadata = { title: "অ্যাডমিন প্যানেল" };

const FILTERS: Array<{ value: AccountFilter; label: string }> = [
  { value: "all", label: "সব অ্যাকাউন্ট" },
  { value: "broken", label: "পেজের সংযোগে সমস্যা" },
  { value: "suspended", label: "স্থগিত" },
];

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const params = await searchParams;
  const get = (k: string) => (Array.isArray(params[k]) ? params[k][0] : params[k]) ?? "";
  const q = get("q").slice(0, 200);
  const filter = FILTERS.find((f) => f.value === get("filter"))?.value ?? "all";
  const { accounts, matched, page, pageCount, stats } = await listAccounts({ q, filter, page: Number.parseInt(get("page"), 10) || 1 });

  const href = (next: { filter?: AccountFilter; page?: number }) => {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    const f = next.filter ?? filter;
    if (f !== "all") query.set("filter", f);
    if (next.page && next.page > 1) query.set("page", String(next.page));
    const s = query.toString();
    return s ? `/admin?${s}` : "/admin";
  };

  return (
    <>
      <PageHeader title="অ্যাডমিন প্যানেল" description="সব অ্যাকাউন্ট, তাদের Facebook পেজ ও AI টোকেন এক জায়গায়।" />

      <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="মোট অ্যাকাউন্ট" value={stats.accounts} />
        <Stat label="কানেক্ট করা পেজ" value={stats.pages} />
        <Stat label="আবার কানেক্ট করতে হবে" value={stats.brokenPages} alert={stats.brokenPages > 0} />
        <Stat label="এই মাসে ব্যবহৃত AI টোকেন" value={stats.tokens} />
      </dl>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="অ্যাকাউন্ট ফিল্টার" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Link
              key={f.value}
              href={href({ filter: f.value })}
              aria-current={f.value === filter ? "page" : undefined}
              className={`chip ${f.value === filter ? "border-brand-400/60 bg-brand-400/10 text-accent" : "hover:bg-fg/[0.06]"}`}
            >
              {f.label}
            </Link>
          ))}
        </nav>
        <search>
          <form className="flex gap-2">
            {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
            <input type="search" name="q" defaultValue={q} aria-label="অ্যাকাউন্ট খুঁজুন" placeholder="নাম বা ইমেইল" className="form-field py-2 text-sm lg:w-64" />
            <button type="submit" className="btn-ghost btn-sm">
              খুঁজুন
            </button>
          </form>
        </search>
      </div>

      {accounts.length === 0 ? (
        <p className="card text-center text-fg-3">কোনো অ্যাকাউন্ট পাওয়া যায়নি।</p>
      ) : (
        <ul className="panel divide-y divide-fg/[0.06]">
          {accounts.map((a) => (
            <AccountRow key={a.id} account={a} />
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-center justify-between gap-3 text-sm text-fg-4">
        <p>{formatTokens(matched)}টি অ্যাকাউন্ট</p>
        {pageCount > 1 && (
          <nav aria-label="পাতা" className="flex items-center gap-2">
            {page > 1 && (
              <Link href={href({ page: page - 1 })} className="btn-ghost btn-sm">
                আগের
              </Link>
            )}
            <span>
              {formatTokens(page)} / {formatTokens(pageCount)}
            </span>
            {page < pageCount && (
              <Link href={href({ page: page + 1 })} className="btn-ghost btn-sm">
                পরের
              </Link>
            )}
          </nav>
        )}
      </div>
    </>
  );
}

function Stat({ label, value, alert = false }: { label: string; value: number; alert?: boolean }) {
  return (
    <div className="panel flex flex-col-reverse justify-end gap-1 p-4">
      <dt className="text-xs text-fg-4">{label}</dt>
      <dd className={`text-2xl font-bold ${alert ? "text-danger" : "text-fg"}`}>{formatTokens(value)}</dd>
    </div>
  );
}

function AccountRow({ account: a }: { account: AdminAccount }) {
  const broken = a.pages.filter((p) => p.token_status !== "active").length;
  return (
    <li>
      <Link
        href={`/admin/accounts/${a.id}`}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-4 transition hover:bg-fg/[0.03] sm:px-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_auto]"
      >
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar url={a.avatarUrl} initials={userInitials(a.name)} />
          <div className="min-w-0">
            <p className="flex items-center gap-2">
              <span className="truncate font-semibold text-fg">{a.name}</span>
              {a.suspended && <span className="shrink-0 rounded-full border border-rose-400/40 bg-rose-500/10 px-2 text-xs font-semibold text-danger">স্থগিত</span>}
            </p>
            <p className="truncate text-sm text-fg-4">{a.email || "ইমেইল নেই"}</p>
          </div>
        </div>
        <div className="order-3 min-w-0 text-sm md:order-none">
          {a.pages.length === 0 ? (
            <p className="text-fg-4">পেজ নেই</p>
          ) : (
            <p className="truncate text-fg-2">
              {a.pages[0].page_name}
              {a.pages.length > 1 && ` +${formatTokens(a.pages.length - 1)}`}
            </p>
          )}
          {broken > 0 ? (
            <p className="text-xs text-danger">{formatTokens(broken)}টি আবার কানেক্ট করতে হবে</p>
          ) : (
            <p className="text-xs text-fg-4">যোগ দিয়েছেন {formatBstDate(a.createdAt)}</p>
          )}
        </div>
        <div className="order-4 min-w-28 md:order-none">
          <p className="mb-1.5 text-xs text-fg-3">
            {formatTokens(a.tokensUsed)} / {formatTokens(a.tokenLimit)} টোকেন
          </p>
          <TokenBar used={a.tokensUsed} limit={a.tokenLimit} />
        </div>
        <Icon name="arrow-right" className="h-4 w-4 justify-self-end text-fg-4" />
      </Link>
    </li>
  );
}
