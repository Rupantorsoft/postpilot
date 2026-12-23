import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";
import { SHARED_SESSION } from "@/lib/supabase/session-cookie";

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

/**
 * Sends a suspended account, or one whose organization has Post Pilot turned off in the website's admin, to
 * /suspended. A failed check lets the request on: RLS refuses their workspace data by itself.
 */
const requireOpen = cache(async (): Promise<void> => {
  const { sub } = await getClaims();
  const supabase = await getServerSupabase();
  const [suspended, closed] = await Promise.all([
    supabase.from("postpilot_suspensions").select("user_id").eq("user_id", sub).maybeSingle(),
    // From the website's database files, so it exists only next to the shared login.
    SHARED_SESSION ? supabase.rpc("app_closed", { p_app: "postpilot" }) : { data: false, error: null },
  ]);
  if (suspended.error) console.error("Suspension check failed", suspended.error.message);
  if (closed.error) console.error("App check failed", closed.error.message);
  if (suspended.data) redirect("/suspended");
  if (closed.data) redirect("/suspended?reason=off");
});

/** Data access layer: the signed-in user, or a redirect to /login (or /suspended). */
export const requireUser = cache(async (): Promise<CurrentUser> => {
  const claims = await getClaims();
  const supabase = await getServerSupabase();
  const [{ data: profile }] = await Promise.all([
    supabase.from("profiles").select("full_name, timezone, avatar_url").eq("id", claims.sub).maybeSingle(),
    requireOpen(),
  ]);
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
  const read = () =>
    supabase
      .from("workspace_members")
      .select("role, workspaces ( id, name, owner_id, created_at, social_accounts ( id, page_name, page_picture_url, token_status, created_at ) )")
      .eq("user_id", userId);
  let [{ data, error }] = await Promise.all([read(), requireOpen()]);
  if (!error && data?.length === 0) {
    // They deleted their Post Pilot data, kept the login for another product, and are back.
    const started = await getAdminSupabase().rpc("postpilot_start_again", { p_user: userId });
    if (started.error) throw new Error(started.error.message);
    ({ data, error } = await read());
  }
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
    // The signup trigger and listWorkspaces() create one, so this should never happen.
    throw new Error("No workspace found for this user");
  }
  return { id: current.id, name: current.name, role: current.role };
});

export function canEdit(role: WorkspaceContext["role"]) {
  return role === "owner" || role === "editor";
}
