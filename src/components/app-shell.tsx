import Link from "next/link";
import { MobileNav, TopNav } from "@/components/app-nav";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { ProfileMenu } from "@/components/profile-menu";
import { ThemeButton } from "@/components/theme-toggle";
import { userInitials } from "@/components/user-avatar";
import { WorkspaceSwitcher, type SwitcherWorkspace } from "@/components/workspace-switcher";
import type { ThemePref } from "@/lib/theme";

type ShellProps = {
  user: { fullName: string; email: string; avatarUrl: string | null };
  isAdmin: boolean;
  workspaces: SwitcherWorkspace[];
  activeWorkspaceId: string;
  theme: ThemePref;
  children: React.ReactNode;
};

/**
 * One top bar, no sidebar, so every page (the studio's chat + canvas most of
 * all) gets the full width. Left: brand + workspace. Middle: the daily
 * destinations, plus the admin panel for admins. Right: theme, new post, account.
 */
export function AppShell({ children, user, isAdmin, workspaces, activeWorkspaceId, theme }: ShellProps) {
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

      <header className="sticky top-0 z-40 border-b border-fg/[0.06] bg-canvas/80 backdrop-blur-xl">
        <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto] items-center gap-3 px-4 sm:px-6 lg:grid-cols-[1fr_auto_1fr] lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Logo showProduct={false} compact />
            <span className="h-6 w-px shrink-0 bg-fg/10" aria-hidden="true" />
            <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
          </div>

          <TopNav isAdmin={isAdmin} />

          <div className="flex items-center justify-end gap-2 sm:gap-2.5">
            <ThemeButton initial={theme} />
            <Link href="/compose" className="btn-primary btn-sm rounded-full" aria-label="নতুন পোস্ট">
              <Icon name="plus" className="h-4 w-4" />
              <span className="hidden sm:inline lg:hidden xl:inline">নতুন পোস্ট</span>
            </Link>
            <ProfileMenu name={user.fullName} email={user.email} initials={userInitials(user.fullName)} avatarUrl={user.avatarUrl} isAdmin={isAdmin} theme={theme} />
          </div>
        </div>
        <MobileNav isAdmin={isAdmin} />
      </header>

      <main id="main" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:py-8 lg:px-8">
        {children}
      </main>
    </div>
  );
}
