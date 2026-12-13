import type { Metadata } from "next";
import Link from "next/link";
import { LinkPending, SearchForm } from "./pending";
import { Badge, IconChip, timeAgo, type ChipTone } from "./ui";
import { Icon, type IconName } from "@/components/icons";
import { PageAvatar } from "@/components/page-avatar";
import { PageHeader } from "@/components/page-header";
import { TokenBar, formatTokens } from "@/components/token-meter";
import { UserAvatar, userInitials } from "@/components/user-avatar";
import { ACCOUNTS_PER_PAGE, listAccounts, requireAdmin, type AccountFilter, type AdminAccount } from "@/lib/data/admin";
import { formatBst, formatBstDate } from "@/lib/time";

export const metadata: Metadata = { title: "অ্যাডমিন প্যানেল" };

const FILTERS: Array<{ value: AccountFilter; label: string }> = [
  { value: "all", label: "সব" },
  { value: "broken", label: "সংযোগে সমস্যা" },
  { value: "suspended", label: "স্থগিত" },
];

/** Shared by the heading row and every account row, so the columns line up. */
const COLUMNS = "lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.7fr)_minmax(0,1.5fr)_minmax(0,1fr)_1.25rem]";

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const params = await searchParams;
  const get = (k: string) => (Array.isArray(params[k]) ? params[k][0] : params[k]) ?? "";
  const q = get("q").trim().slice(0, 200);
  const filter = FILTERS.find((f) => f.value === get("filter"))?.value ?? "all";
  const { accounts, counts, matched, page, pageCount, stats } = await listAccounts({ q, filter, page: Number.parseInt(get("page"), 10) || 1 });

  const href = (next: { filter?: AccountFilter; page?: number; q?: string }) => {
    const query = new URLSearchParams();
    const search = next.q ?? q;
    if (search) query.set("q", search);
    const f = next.filter ?? filter;
    if (f !== "all") query.set("filter", f);
    if (next.page && next.page > 1) query.set("page", String(next.page));
    const s = query.toString();
    return s ? `/admin?${s}` : "/admin";
  };
  const first = (page - 1) * ACCOUNTS_PER_PAGE + 1;

  return (
    <>
      <PageHeader title="অ্যাডমিন প্যানেল" description="সব অ্যাকাউন্ট, তাদের Facebook পেজ ও AI টোকেন এক জায়গায়।" />

      <dl className="mb-8 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat icon="layers" tone="brand" label="মোট অ্যাকাউন্ট" value={stats.accounts} foot={`এই সপ্তাহে নতুন ${formatTokens(stats.newAccounts)}টি`} />
        <Stat icon="clock" tone="emerald" label="সক্রিয় অ্যাকাউন্ট" value={stats.activeAccounts} foot="গত ৭ দিনে লগইন করেছেন" />
        <Stat
          icon="facebook"
          tone={stats.brokenPages > 0 ? "rose" : "brand"}
          label="Facebook পেজ"
          value={stats.pages}
          foot={
            stats.brokenPages > 0 ? (
              <Link href="/admin?filter=broken" className="inline-flex items-center gap-1 font-semibold text-danger underline-offset-4 hover:underline">
                {formatTokens(stats.brokenPages)}টিতে সমস্যা, দেখুন
                <LinkPending>
                  <Icon name="arrow-right" className="h-3.5 w-3.5 shrink-0" />
                </LinkPending>
              </Link>
            ) : (
              "সব পেজের সংযোগ ঠিক আছে"
            )
          }
        />
        <Stat icon="spark" tone="iris" label="AI টোকেন" value={stats.tokens} foot="এই মাসে সবার মোট ব্যবহার" />
      </dl>

      <section aria-labelledby="accounts-title" className="panel overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-fg/[0.07] p-4 sm:p-5 lg:flex-row lg:items-center">
          <h2 id="accounts-title" className="text-lg font-semibold text-fg">
            অ্যাকাউন্ট
          </h2>
          <nav aria-label="অ্যাকাউন্ট ফিল্টার" className="min-w-0 lg:mr-auto">
            <ul className="flex rounded-xl border border-fg/[0.07] bg-fg/[0.03] p-1 lg:inline-flex">
              {FILTERS.map((f) => {
                const active = f.value === filter;
                return (
                  <li key={f.value} className="flex-auto">
                    <Link
                      href={href({ filter: f.value })}
                      scroll={false}
                      aria-current={active ? "true" : undefined}
                      className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm whitespace-nowrap transition sm:px-3.5 lg:min-h-9 ${
                        active ? "bg-surface font-semibold text-fg shadow-sm ring-1 ring-fg/10" : "text-fg-3 hover:bg-fg/[0.05] hover:text-fg"
                      }`}
                    >
                      {f.label}
                      <LinkPending>
                        <span className={`text-xs ${f.value === "broken" && counts.broken > 0 ? "font-semibold text-danger" : "text-fg-3"}`}>{formatTokens(counts[f.value])}</span>
                      </LinkPending>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <search>
            <SearchForm>
              {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
              <input
                key={q}
                type="search"
                name="q"
                defaultValue={q}
                aria-label="নাম বা ইমেইল দিয়ে অ্যাকাউন্ট খুঁজুন"
                placeholder="নাম বা ইমেইল"
                className="form-field min-w-0 py-2 lg:w-60"
              />
            </SearchForm>
          </search>
        </div>

        {q && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-fg/[0.07] px-4 py-3 text-sm text-fg-3 sm:px-5">
            <span className="min-w-0 break-words">
              “<strong className="font-semibold text-fg">{q}</strong>” খুঁজে {formatTokens(matched)}টি পাওয়া গেছে
            </span>
            <Link href={href({ q: "" })} className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
              <LinkPending>
                <Icon name="x" className="h-3.5 w-3.5" />
              </LinkPending>
              খোঁজা মুছুন
            </Link>
          </p>
        )}

        {accounts.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <IconChip icon={filter === "broken" && !q ? "check" : "layers"} tone={filter === "broken" && !q ? "emerald" : "neutral"} />
            <p className="mt-4 font-semibold text-fg">{q ? "কোনো অ্যাকাউন্ট পাওয়া যায়নি" : filter === "broken" ? "সব পেজের সংযোগ ঠিক আছে" : filter === "suspended" ? "কোনো অ্যাকাউন্ট স্থগিত নেই" : "এখনো কোনো অ্যাকাউন্ট নেই"}</p>
            {(q || filter !== "all") && (
              <Link href="/admin" className="btn-ghost btn-sm mt-4">
                সব অ্যাকাউন্ট দেখুন
              </Link>
            )}
          </div>
        ) : (
          <>
            {/* Visual headings only: each row repeats its labels for screen readers. */}
            <div aria-hidden="true" className={`hidden gap-x-5 border-b border-fg/[0.07] bg-fg/[0.02] px-5 py-2.5 text-xs font-semibold text-fg-3 lg:grid ${COLUMNS}`}>
              <span>নাম ও ইমেইল</span>
              <span>Facebook পেজ</span>
              <span>AI টোকেন (এই মাস)</span>
              <span>শেষ লগইন</span>
            </div>
            <ul className="divide-y divide-fg/[0.06]">
              {accounts.map((a) => (
                <AccountRow key={a.id} account={a} />
              ))}
            </ul>
          </>
        )}

        {matched > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-fg/[0.07] px-4 py-3 text-sm text-fg-3 sm:px-5">
            <p>
              {formatTokens(matched)}টির মধ্যে {formatTokens(first)}–{formatTokens(first + accounts.length - 1)}
            </p>
            {pageCount > 1 && (
              <nav aria-label="পাতা" className="flex items-center gap-3">
                {page > 1 && (
                  <Link href={href({ page: page - 1 })} className="btn-ghost btn-sm">
                    <LinkPending>আগের</LinkPending>
                  </Link>
                )}
                <span>
                  পাতা {formatTokens(page)} / {formatTokens(pageCount)}
                </span>
                {page < pageCount && (
                  <Link href={href({ page: page + 1 })} className="btn-ghost btn-sm">
                    <LinkPending>পরের</LinkPending>
                  </Link>
                )}
              </nav>
            )}
          </div>
        )}
      </section>
    </>
  );
}

function Stat({ icon, tone, label, value, foot }: { icon: IconName; tone: ChipTone; label: string; value: number; foot: React.ReactNode }) {
  return (
    <div className="panel flex min-w-0 flex-col p-4 sm:p-5">
      <dt className="flex items-center gap-2.5 text-sm text-fg-3 sm:gap-3">
        <IconChip icon={icon} tone={tone} small />
        {label}
      </dt>
      <dd className="mt-3 font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl">{formatTokens(value)}</dd>
      <dd className="mt-1 text-xs text-fg-3">{foot}</dd>
    </div>
  );
}

function AccountRow({ account: a }: { account: AdminAccount }) {
  const broken = a.pages.filter((p) => p.token_status !== "active");
  const page = broken[0] ?? a.pages[0];
  return (
    <li className="relative transition hover:bg-fg/[0.03]">
      <div className={`grid grid-cols-2 items-center gap-x-5 gap-y-4 px-4 py-4 sm:px-5 ${COLUMNS}`}>
        <div className="col-span-2 flex min-w-0 items-center gap-3 lg:col-span-1">
          <UserAvatar url={a.avatarUrl} initials={userInitials(a.name)} className="h-10 w-10 text-sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {/* The link covers the whole row, but only the name is read out. */}
              <Link href={`/admin/accounts/${a.id}`} className="truncate font-semibold text-fg after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand-400">
                {a.name}
              </Link>
              {a.suspended && <Badge tone="danger">স্থগিত</Badge>}
            </div>
            <p className="truncate text-sm text-fg-3">{a.email || "ইমেইল নেই"}</p>
          </div>
          <Icon name="arrow-right" className="h-4 w-4 shrink-0 text-fg-3 lg:hidden" />
        </div>

        <div className="col-span-2 flex min-w-0 items-center gap-2.5 text-sm lg:col-span-1">
          <span className="sr-only">Facebook পেজ:</span>
          {page ? (
            <>
              <span className="shrink-0">
                <PageAvatar name={page.page_name} url={page.page_picture_url} size={32} />
              </span>
              <div className="min-w-0">
                <p className="flex gap-1.5 text-fg-2">
                  <span className="truncate">{page.page_name}</span>
                  {a.pages.length > 1 && <span className="shrink-0 text-fg-3">+{formatTokens(a.pages.length - 1)}</span>}
                </p>
                <p className={`text-xs ${broken.length ? "font-medium text-danger" : "text-success"}`}>
                  {broken.length ? `${formatTokens(broken.length)}টি আবার কানেক্ট করতে হবে` : "সংযোগ ঠিক আছে"}
                </p>
              </div>
            </>
          ) : (
            <span className="text-fg-3">কোনো পেজ নেই</span>
          )}
        </div>

        <div className="min-w-0">
          <p className="text-xs text-fg-3 lg:sr-only">AI টোকেন</p>
          {a.tokenLimit > 0 ? (
            <>
              <p className="mb-1.5 truncate text-xs text-fg-3">
                <span className="text-sm font-semibold text-fg">{formatTokens(a.tokensUsed)}</span> / {formatTokens(a.tokenLimit)}
              </p>
              <TokenBar used={a.tokensUsed} limit={a.tokenLimit} />
            </>
          ) : (
            <p className="text-sm text-fg-3">বন্ধ করা আছে</p>
          )}
        </div>

        <div className="min-w-0 self-start lg:self-center" title={`যোগ দিয়েছেন ${formatBstDate(a.createdAt)}${a.lastSignInAt ? ` · শেষ লগইন ${formatBst(a.lastSignInAt)}` : ""}`}>
          <p className="text-xs text-fg-3 lg:sr-only">শেষ লগইন</p>
          <p className="text-sm text-fg-2">{a.lastSignInAt ? timeAgo(a.lastSignInAt) : "কখনো নয়"}</p>
        </div>
        <Icon name="arrow-right" className="hidden h-4 w-4 text-fg-3 lg:block" />
      </div>
    </li>
  );
}
