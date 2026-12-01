import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase/server";

export type CurrentUser = { id: string; email: string; fullName: string; timezone: string };
export type WorkspaceContext = { id: string; name: string; role: "owner" | "editor" | "approver" };

type Claims = { sub: string; email: string; meta: { full_name?: string; name?: string } };

/**
 * Verified session claims for this request. getClaims() checks the JWT
 * signature locally against the project's cached public keys (ES256), so
 * unlike getUser() it costs no network round trip to Supabase.
 */
const getClaims = cache(async (): Promise<Claims> => {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) redirect("/login");
  return { sub: claims.sub, email: (claims.email as string | undefined) ?? "", meta: (claims.user_metadata as Claims["meta"]) ?? {} };
});

/** Data access layer: the signed-in user, or a redirect to /login. */
export const requireUser = cache(async (): Promise<CurrentUser> => {
  const claims = await getClaims();
  const supabase = await getServerSupabase();
  const { data: profile } = await supabase.from("profiles").select("full_name, timezone").eq("id", claims.sub).maybeSingle();
  return {
    id: claims.sub,
    email: claims.email,
    fullName: profile?.full_name || claims.meta.full_name || claims.meta.name || claims.email.split("@")[0],
    timezone: profile?.timezone ?? "Asia/Dhaka",
  };
});

/** The user's current workspace (Phase 1: the first one they belong to, owned first). */
export const requireWorkspace = cache(async (): Promise<WorkspaceContext> => {
  const user = { id: (await getClaims()).sub };
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("workspace_members")
    .select("role, workspaces ( id, name, owner_id, created_at )")
    .eq("user_id", user.id);
  type Row = { role: WorkspaceContext["role"]; workspaces: { id: string; name: string; owner_id: string; created_at: string } | null };
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.workspaces);
  rows.sort((a, b) => {
    const ao = a.workspaces!.owner_id === user.id ? 0 : 1;
    const bo = b.workspaces!.owner_id === user.id ? 0 : 1;
    return ao - bo || a.workspaces!.created_at.localeCompare(b.workspaces!.created_at);
  });
  const first = rows[0];
  if (!first) {
    // The signup trigger should always create one; this only happens if the
    // migration ran after the account existed and the backfill was skipped.
    throw new Error("No workspace found for this user");
  }
  return { id: first.workspaces!.id, name: first.workspaces!.name, role: first.role };
});

export function canEdit(role: WorkspaceContext["role"]) {
  return role === "owner" || role === "editor";
}
