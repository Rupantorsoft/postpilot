import Link from "next/link";
import { MobileDrawer, NavLinks } from "@/components/app-nav";
import { BetaPill } from "@/components/beta-pill";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { formatBstDate, toBengaliDigits } from "@/lib/time";

function initials(name: string) {
  const parts = name.replace(/^(md|mohammad|mohammed)\.?\s+/i, "").trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

function Sidebar({ name, email, workspace }: { name: string; email: string; workspace: string }) {
  return (
    <div className="panel flex h-full flex-col overflow-y-auto px-4 py-5">
      <div className="flex items-center justify-between px-1">
        <Logo />
      </div>
      <div className="mt-4 px-1">
        <BetaPill />
      </div>

      <Link href="/compose" className="btn-primary mt-6 w-full rounded-xl py-3">
        <Icon name="plus" className="h-4 w-4" /> নতুন পোস্ট
      </Link>

      <div className="mt-7 flex-1">
        <NavLinks />
      </div>

      <div className="mt-6 rounded-2xl border border-brand-400/15 bg-gradient-to-b from-brand-400/[0.08] to-iris-500/[0.04] p-4">
        <span className="icon-chip h-9 w-9 border-brand-400/20 bg-brand-400/10 text-brand-300">
          <Icon name="spark" className="h-4 w-4" />
        </span>
        <p className="mt-3 text-sm font-semibold text-white">AI চ্যাট আসছে</p>
        <p className="mt-1 text-xs leading-5 text-slate-400">চ্যাট করেই পুরো মাসের পোস্ট — আপনার পেজের স্টাইলে।</p>
        <Link href="/chat" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-300 hover:text-brand-200">
          বিস্তারিত <Icon name="arrow-right" className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="mt-4 flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-iris-500 font-display text-sm font-bold text-ink-950">
          {initials(name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{name}</p>
          <p className="truncate text-xs text-slate-500" title={email}>
            {workspace}
          </p>
        </div>
        <form action="/auth/signout" method="post">
          <button type="submit" className="rounded-lg p-2 text-slate-500 transition hover:bg-white/5 hover:text-white" aria-label="লগআউট" title="লগআউট">
            <Icon name="logout" className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}

export function AppShell({ user, workspaceName, children }: { user: { fullName: string; email: string }; workspaceName: string; children: React.ReactNode }) {
  const today = formatBstDate(new Date());
  const sidebar = <Sidebar name={user.fullName} email={user.email} workspace={workspaceName} />;

  return (
    <div className="relative min-h-dvh">
      <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden="true">
        <div className="bg-glow absolute -top-40 left-1/3 h-96 w-[36rem] opacity-40" />
        <div className="bg-grid absolute inset-0 opacity-40" />
      </div>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:rounded-full focus:bg-brand-400 focus:px-4 focus:py-2 focus:text-ink-950"
      >
        মূল অংশে যান
      </a>

      <aside className="fixed inset-y-0 left-0 hidden w-72 p-3 lg:block">{sidebar}</aside>

      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 border-b border-white/[0.05] bg-ink-950/75 backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <MobileDrawer>{sidebar}</MobileDrawer>
            <div className="lg:hidden">
              <Logo showProduct={false} />
            </div>
            <span className="chip ml-auto hidden sm:inline-flex">
              <Icon name="calendar" className="h-4 w-4 text-slate-500" />
              {today}
              <span className="text-slate-600">·</span>
              <span className="font-display text-brand-300">BST</span>
            </span>
            <Link href="/compose" className="btn-primary btn-sm ml-auto rounded-xl sm:ml-0">
              <Icon name="plus" className="h-4 w-4" /> <span className="hidden sm:inline">নতুন পোস্ট</span>
            </Link>
            <span
              className="hidden h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-iris-500 font-display text-xs font-bold text-ink-950 sm:flex"
              title={user.fullName}
              aria-hidden="true"
            >
              {initials(user.fullName)}
            </span>
          </div>
        </header>

        <main id="main" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:py-8 lg:px-8">
          {children}
        </main>
        <footer className="mx-auto max-w-7xl px-4 pb-8 text-xs text-slate-600 sm:px-6 lg:px-8">
          Post Pilot · Rupantorsoft · সময় বাংলাদেশ (BST, UTC+{toBengaliDigits(6)})
        </footer>
      </div>
    </div>
  );
}
