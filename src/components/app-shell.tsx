import Link from "next/link";
import { MobileDrawer, NavLinks } from "@/components/app-nav";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { ProfileMenu } from "@/components/profile-menu";
import { ThemeButton } from "@/components/theme-toggle";
import { WorkspaceSwitcher, type SwitcherWorkspace } from "@/components/workspace-switcher";
import type { ThemePref } from "@/lib/theme";
import { formatBstDate } from "@/lib/time";

function initials(name: string) {
  const parts = name
    .replace(/^(md|mohammad|mohammed)\.?\s+/i, "")
    .trim()
    .split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

type ShellProps = {
  user: { fullName: string; email: string };
  workspaces: SwitcherWorkspace[];
  activeWorkspaceId: string;
  theme: ThemePref;
  children: React.ReactNode;
};

function Sidebar({ user, workspaces, activeWorkspaceId, theme }: Omit<ShellProps, "children">) {
  return (
    <div className="panel flex h-full flex-col px-3 py-4">
      <div className="px-2">
        <Logo />
      </div>
      <div className="mt-5">
        <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
      </div>
      {/* Only the middle scrolls, so the menus at the top and bottom are never clipped. */}
      <div className="-mx-1 mt-5 min-h-0 flex-1 overflow-y-auto px-1">
        <NavLinks />
      </div>
      <div className="mt-3 shrink-0">
        <ProfileMenu variant="sidebar" name={user.fullName} email={user.email} initials={initials(user.fullName)} theme={theme} />
      </div>
    </div>
  );
}

export function AppShell({ children, ...props }: ShellProps) {
  const sidebar = <Sidebar {...props} />;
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
        <header className="sticky top-0 z-30 border-b border-fg/[0.05] bg-canvas/75 backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 sm:gap-3 sm:px-6 lg:px-8">
            <MobileDrawer>{sidebar}</MobileDrawer>
            <div className="lg:hidden">
              <Logo showProduct={false} />
            </div>
            <span className="chip ml-auto hidden md:inline-flex">
              <Icon name="calendar" className="h-4 w-4 text-fg-4" />
              {formatBstDate(new Date())}
              <span className="text-fg-5">·</span>
              <span className="font-display text-accent">BST</span>
            </span>
            <span className="ml-auto md:ml-0">
              <ThemeButton initial={props.theme} />
            </span>
            <Link href="/compose" className="btn-primary btn-sm rounded-xl">
              <Icon name="plus" className="h-4 w-4" /> <span className="hidden sm:inline">নতুন পোস্ট</span>
            </Link>
            <ProfileMenu variant="header" name={props.user.fullName} email={props.user.email} initials={initials(props.user.fullName)} theme={props.theme} />
          </div>
        </header>

        <main id="main" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
