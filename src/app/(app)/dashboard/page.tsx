import type { Metadata } from "next";
import { DashboardView, type AiUsageRow } from "./view";
import { listPages } from "@/lib/data/pages";
import { requireUser, requireWorkspace } from "@/lib/data/session";
import { POST_COLUMNS, type PostRow } from "@/lib/posts";
import { getServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "ওভারভিউ" };

export default async function DashboardPage() {
  const [user, workspace] = await Promise.all([requireUser(), requireWorkspace()]);
  const supabase = await getServerSupabase();
  const now = new Date();
  const since = new Date(now.getTime() - 45 * 864e5).toISOString();
  const [pages, { data }, usage] = await Promise.all([
    listPages(workspace.id),
    supabase.from("posts").select(POST_COLUMNS).eq("workspace_id", workspace.id).order("updated_at", { ascending: false }).limit(2000),
    supabase
      .from("ai_usage_events")
      .select("created_at, input_tokens, output_tokens, total_tokens")
      .eq("workspace_id", workspace.id)
      .gte("created_at", since)
      .limit(10000),
  ]);
  return <DashboardView fullName={user.fullName} workspaceName={workspace.name} pages={pages} posts={(data ?? []) as PostRow[]}
      // null when the ai_usage migration has not been applied yet.
      aiUsage={usage.error ? null : ((usage.data ?? []) as AiUsageRow[])} now={now} />;
}
