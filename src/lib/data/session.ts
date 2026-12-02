import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase/server";

export type CurrentUser = { id: string; email: string; fullName: string; timezone: string; avatarUrl: string | null };
export type WorkspaceRole = "owner" | "editor" | "approver";
export type WorkspaceContext = { id: string; name: string; role: WorkspaceRole };
export type WorkspacePageSummary = { id: string; page_name: string; page_picture_url: string | null; token_status: string };
export type WorkspaceSummary = WorkspaceContext & { isOwner: boolean; createdAt: string; pages: WorkspacePageSummary[] };

/** Cookie holding the id of the workspace the user is working in. Membership is re-checked on every read. */
export const ACTIVE_WORKSPACE_COOKIE = "pp_ws";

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
  const { data: profile } = await supabase.from("profiles").select("full_name, timezone, avatar_url").eq("id", claims.sub).maybeSingle();
  return {
    id: claims.sub,
    email: claims.email,
    fullName: profile?.full_name || claims.meta.full_name || claims.meta.name || claims.email.split("@")[0],
    timezone: profile?.timezone ?? "Asia/Dhaka",
    avatarUrl: profile?.avatar_url || null,
  };
});

/**
 * Every workspace the user belongs to, with its connected pages, in one query.
 * Order: owned first, then oldest first. RLS limits rows to the user's memberships.
 */
export const listWorkspaces = cache(async (): Promise<WorkspaceSummary[]> => {
  const userId = (await getClaims()).sub;
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("workspace_members")
    .select("role, workspaces ( id, name, owner_id, created_at, social_accounts ( id, page_name, page_picture_url, token_status, created_at ) )")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  type Row = {
    role: WorkspaceRole;
    workspaces: {
      id: string;
      name: string;
      owner_id: string;
      created_at: string;
      social_accounts: Array<WorkspacePageSummary & { created_at: string }> | null;
    } | null;
  };
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.workspaces)
    .map((r) => {
      const w = r.workspaces!;
      const pages = [...(w.social_accounts ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
      return {
        id: w.id,
        name: w.name,
        role: r.role,
        isOwner: w.owner_id === userId,
        createdAt: w.created_at,
        pages: pages.map(({ id, page_name, page_picture_url, token_status }) => ({ id, page_name, page_picture_url, token_status })),
      };
    })
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || a.createdAt.localeCompare(b.createdAt));
});

/** The workspace the user is working in: the one in the cookie if they are still a member, else their first. */
export const requireWorkspace = cache(async (): Promise<WorkspaceContext> => {
  const [all, jar] = await Promise.all([listWorkspaces(), cookies()]);
  const wanted = jar.get(ACTIVE_WORKSPACE_COOKIE)?.value;
  const current = all.find((w) => w.id === wanted) ?? all[0];
  if (!current) {
    // The signup trigger should always create one; this only happens if the
    // migration ran after the account existed and the backfill was skipped.
    throw new Error("No workspace found for this user");
  }
  return { id: current.id, name: current.name, role: current.role };
});

export function canEdit(role: WorkspaceContext["role"]) {
  return role === "owner" || role === "editor";
}
