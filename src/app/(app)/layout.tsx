import { cookies } from "next/headers";
import { AppShell } from "@/components/app-shell";
import { isPlatformAdmin } from "@/lib/data/admin";
import { listWorkspaces, requireUser, requireWorkspace } from "@/lib/data/session";
import { THEME_COOKIE, parseTheme } from "@/lib/theme";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, workspace, workspaces, jar] = await Promise.all([requireUser(), requireWorkspace(), listWorkspaces(), cookies()]);
  const isAdmin = await isPlatformAdmin(user.id);
  return (
    <AppShell
      user={user}
      isAdmin={isAdmin}
      workspaces={workspaces.map(({ id, name, role, pages }) => ({ id, name, role, pages }))}
      activeWorkspaceId={workspace.id}
      theme={parseTheme(jar.get(THEME_COOKIE)?.value)}
    >
      {children}
    </AppShell>
  );
}
