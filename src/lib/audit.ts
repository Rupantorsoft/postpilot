import "server-only";

import { getAdminSupabase } from "@/lib/supabase/admin";

export type AuditAction =
  | "page.connect"
  | "page.disconnect"
  | "page.token_expired"
  | "post.publish"
  | "post.publish_failed"
  | "post.delete"
  | "account.delete"
  | "workspace.create"
  | "workspace.delete"
  | "meta.deauthorize"
  | "meta.data_deletion"
  | "admin.suspend"
  | "admin.restore"
  | "admin.token_limit";

export async function audit(entry: {
  workspaceId: string | null;
  actorId: string | null;
  action: AuditAction;
  targetId?: string | null;
  details?: Record<string, unknown>;
}) {
  const { error } = await getAdminSupabase().from("audit_log").insert({
    workspace_id: entry.workspaceId,
    actor_id: entry.actorId,
    action: entry.action,
    target_id: entry.targetId ?? null,
    details: entry.details ?? {},
  });
  if (error) console.error("audit_log insert failed", error.message);
}
