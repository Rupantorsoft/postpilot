import type { Metadata } from "next";
import { Studio } from "./studio";
import { geminiApiKey, getTokenBudget } from "@/lib/ai";
import { listPages } from "@/lib/data/pages";
import { canEdit, requireUser, requireWorkspace } from "@/lib/data/session";

export const metadata: Metadata = { title: "AI স্টুডিও" };

export default async function StudioPage() {
  const [user, workspace] = await Promise.all([requireUser(), requireWorkspace()]);
  const [pages, budget] = await Promise.all([listPages(workspace.id), getTokenBudget(user.id)]);
  return (
    <Studio
      key={workspace.id}
      workspaceId={workspace.id}
      workspaceName={workspace.name}
      firstName={user.fullName.replace(/^(md|mohammad|mohammed)\.?\s+/i, "").split(/\s+/)[0] || user.fullName}
      pages={pages.filter((p) => p.token_status === "active").map((p) => ({ id: p.id, name: p.page_name, picture: p.page_picture_url }))}
      aiReady={Boolean(geminiApiKey())}
      canSave={canEdit(workspace.role)}
      budget={{ available: budget.available, used: budget.used, limit: budget.limit, remaining: budget.remaining, resetsAt: budget.resetsAt }}
    />
  );
}
