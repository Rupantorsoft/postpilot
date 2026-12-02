import type { Metadata } from "next";
import { DashboardView } from "./view";
import { getTokenBudget } from "@/lib/ai";
import { listPages } from "@/lib/data/pages";
import { requireUser, requireWorkspace } from "@/lib/data/session";
import { POST_COLUMNS, type PostRow } from "@/lib/posts";
import { getServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "ওভারভিউ" };

export default async function DashboardPage() {
  const [user, workspace] = await Promise.all([requireUser(), requireWorkspace()]);
  const supabase = await getServerSupabase();
  const now = new Date();
  const [pages, { data }, usage] = await Promise.all([
    listPages(workspace.id),
    supabase.from("posts").select(POST_COLUMNS).eq("workspace_id", workspace.id).order("updated_at", { ascending: false }).limit(2000),
    getTokenBudget(user.id, now),
  ]);
  return <DashboardView fullName={user.fullName} workspaceName={workspace.name} pages={pages} posts={(data ?? []) as PostRow[]}
      tokenBudget={usage} now={now} />;
}
