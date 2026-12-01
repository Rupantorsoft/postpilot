import { AppShell } from "@/components/app-shell";
import { requireUser, requireWorkspace } from "@/lib/data/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, workspace] = await Promise.all([requireUser(), requireWorkspace()]);
  return (
    <AppShell user={user} workspaceName={workspace.name}>
      {children}
    </AppShell>
  );
}
