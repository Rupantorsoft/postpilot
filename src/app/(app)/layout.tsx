import Link from "next/link";
import { AppNav } from "@/components/app-nav";
import { BetaPill } from "@/components/beta-pill";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { requireUser, requireWorkspace } from "@/lib/data/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, workspace] = await Promise.all([requireUser(), requireWorkspace()]);

  return (
    <div className="min-h-dvh md:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-brand-400 focus:px-4 focus:py-2 focus:text-ink-950">
        মূল অংশে যান
      </a>

      <aside className="hidden w-64 shrink-0 flex-col border-r border-white/5 bg-ink-900/60 px-4 py-6 md:sticky md:top-0 md:flex md:h-dvh">
        <div className="px-2">
          <Logo />
        </div>
        <div className="mt-4 px-2">
          <BetaPill />
        </div>
        <Link href="/compose" className="btn-primary mt-6 w-full">
          <Icon name="plus" className="h-4 w-4" /> নতুন পোস্ট
        </Link>
        <div className="mt-6 flex-1">
          <AppNav variant="sidebar" />
        </div>
        <div className="border-t border-white/5 px-2 pt-4">
          <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
          <p className="truncate text-xs text-slate-500">{workspace.name}</p>
          <form action="/auth/signout" method="post" className="mt-3">
            <button type="submit" className="flex items-center gap-2 text-sm text-slate-400 hover:text-white">
              <Icon name="logout" className="h-4 w-4" /> লগআউট
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-white/5 bg-ink-950/90 px-4 pt-4 backdrop-blur md:hidden">
          <div className="mb-3 flex items-center justify-between">
            <Logo />
            <div className="flex items-center gap-2">
              <BetaPill />
              <form action="/auth/signout" method="post">
                <button type="submit" className="rounded-full p-2 text-slate-400 hover:text-white" aria-label="লগআউট">
                  <Icon name="logout" />
                </button>
              </form>
            </div>
          </div>
          <AppNav variant="bar" />
        </header>
        <main id="main" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
