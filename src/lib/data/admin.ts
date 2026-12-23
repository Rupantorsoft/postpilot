import "server-only";

import { cache } from "react";
import { notFound } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { DEFAULT_MONTHLY_TOKENS, monthStartDhaka } from "@/lib/ai";
import { PAGE_COLUMNS, type ConnectedPage } from "@/lib/data/pages";
import { requireUser, type CurrentUser } from "@/lib/data/session";
import { getAdminSupabase } from "@/lib/supabase/admin";

/** True only when the user is listed in platform_admins. Any error counts as "no". */
export const isPlatformAdmin = cache(async (userId: string): Promise<boolean> => {
  const { data, error } = await getAdminSupabase().from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (error) console.warn("platform_admins check failed", error.code);
  return !error && data?.user_id === userId;
});

/** Guards every admin page and action. Everyone else gets a 404, so the area stays unannounced. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!(await isPlatformAdmin(user.id))) notFound();
  return user;
}

export type AccountFilter = "all" | "broken" | "suspended";
export type AdminPage = ConnectedPage & { workspace_id: string };
export type AdminAccount = {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  suspended: boolean;
  createdAt: string;
  lastSignInAt: string | null;
  pages: AdminPage[];
  tokensUsed: number;
  tokenLimit: number;
};

export const ACCOUNTS_PER_PAGE = 25;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Before postpilot_suspensions existed, suspending banned the shared login. Those bans still count until restored. */
const isBanned = (u: User) => Boolean(u.banned_until && Date.parse(u.banned_until) > Date.now());
const metaName = (u: User) => (u.user_metadata?.full_name || u.user_metadata?.name || u.email?.split("@")[0] || "—") as string;

/** Supabase Auth has no search, so the users are read in full and filtered here. Fine for thousands of accounts. */
async function allUsers(): Promise<User[]> {
  const users: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await getAdminSupabase().auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    users.push(...data.users);
    if (data.users.length < 1000) return users;
  }
}

/** Ids of users who own a workspace with a Page that must be reconnected. */
async function ownersWithBrokenPages(): Promise<Set<string>> {
  const { data, error } = await getAdminSupabase().from("social_accounts").select("workspaces ( owner_id )").neq("token_status", "active");
  if (error) throw new Error(error.message);
  return new Set(((data ?? []) as unknown as Array<{ workspaces: { owner_id: string } }>).map((r) => r.workspaces.owner_id));
}

async function suspendedIds(): Promise<Set<string>> {
  const { data, error } = await getAdminSupabase().from("postpilot_suspensions").select("user_id");
  if (error) throw new Error(error.message);
  return new Set(data.map((r) => r.user_id as string));
}

export async function listAccounts({ q, filter, page }: { q: string; filter: AccountFilter; page: number }) {
  const db = getAdminSupabase();
  const since = monthStartDhaka().toISOString();
  const [users, broken, suspended, overview] = await Promise.all([
    allUsers(),
    ownersWithBrokenPages(),
    suspendedIds(),
    db.rpc("admin_overview", { since }).single<{ pages: number; broken_pages: number; tokens: number }>(),
  ]);
  if (overview.error) throw new Error(overview.error.message);

  const isSuspended = (u: User) => suspended.has(u.id) || isBanned(u);
  const needle = q.trim().toLowerCase();
  const matches = users
    .filter((u) => filter !== "suspended" || isSuspended(u))
    .filter((u) => filter !== "broken" || broken.has(u.id))
    .filter((u) => !needle || u.email?.toLowerCase().includes(needle) || metaName(u).toLowerCase().includes(needle))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const pageCount = Math.max(1, Math.ceil(matches.length / ACCOUNTS_PER_PAGE));
  const current = Math.min(Math.max(1, page), pageCount);
  const shown = matches.slice((current - 1) * ACCOUNTS_PER_PAGE, current * ACCOUNTS_PER_PAGE);
  const ids = shown.map((u) => u.id);

  const [profiles, workspaces, usage] = await Promise.all([
    db.from("profiles").select("id, full_name, avatar_url, ai_monthly_token_limit").in("id", ids),
    db.from("workspaces").select(`owner_id, social_accounts ( workspace_id, ${PAGE_COLUMNS} )`).in("owner_id", ids),
    db.rpc("admin_token_usage", { since, user_ids: ids }),
  ]);
  const failed = profiles.error ?? workspaces.error ?? usage.error;
  if (failed) throw new Error(failed.message);

  const profileOf = new Map((profiles.data ?? []).map((p) => [p.id as string, p]));
  const usedBy = new Map(((usage.data ?? []) as Array<{ user_id: string; tokens: number }>).map((r) => [r.user_id, Number(r.tokens)]));
  const accounts: AdminAccount[] = shown.map((u) => {
    const profile = profileOf.get(u.id);
    return {
      id: u.id,
      email: u.email ?? "",
      name: profile?.full_name || metaName(u),
      avatarUrl: profile?.avatar_url || null,
      suspended: isSuspended(u),
      createdAt: u.created_at,
      lastSignInAt: u.last_sign_in_at ?? null,
      pages: (workspaces.data ?? []).filter((w) => w.owner_id === u.id).flatMap((w) => w.social_accounts as unknown as AdminPage[]),
      tokensUsed: usedBy.get(u.id) ?? 0,
      tokenLimit: profile?.ai_monthly_token_limit ?? DEFAULT_MONTHLY_TOKENS,
    };
  });

  const weekAgo = Date.now() - WEEK_MS;
  return {
    accounts,
    /** Accounts behind each filter, before the search is applied. */
    counts: { all: users.length, broken: users.filter((u) => broken.has(u.id)).length, suspended: users.filter(isSuspended).length },
    matched: matches.length,
    page: current,
    pageCount,
    stats: {
      accounts: users.length,
      newAccounts: users.filter((u) => Date.parse(u.created_at) >= weekAgo).length,
      activeAccounts: users.filter((u) => u.last_sign_in_at && Date.parse(u.last_sign_in_at) >= weekAgo).length,
      pages: Number(overview.data.pages),
      brokenPages: Number(overview.data.broken_pages),
      tokens: Number(overview.data.tokens),
    },
  };
}

export type AdminWorkspace = { id: string; name: string; pages: AdminPage[] };
export type AuditRow = { id: number; action: string; actor_id: string | null; details: Record<string, unknown>; created_at: string };

/** One account with the workspaces it owns. Null when the user doesn't exist. */
export async function getAccount(userId: string) {
  const db = getAdminSupabase();
  const [{ data: auth, error: authError }, profile, workspaces, suspension, admin] = await Promise.all([
    db.auth.admin.getUserById(userId),
    db.from("profiles").select("full_name, avatar_url, ai_monthly_token_limit").eq("id", userId).maybeSingle(),
    db.from("workspaces").select(`id, name, social_accounts ( workspace_id, ${PAGE_COLUMNS} )`).eq("owner_id", userId).order("created_at"),
    db.from("postpilot_suspensions").select("user_id").eq("user_id", userId).maybeSingle(),
    isPlatformAdmin(userId),
  ]);
  if (authError) {
    if (authError.status === 404) return null;
    throw new Error(authError.message);
  }
  const u = auth.user;
  const failed = profile.error ?? workspaces.error ?? suspension.error;
  if (failed) throw new Error(failed.message);

  const owned = (workspaces.data ?? []) as unknown as Array<{ id: string; name: string; social_accounts: AdminPage[] }>;
  // Everything in the account's workspaces, plus admin actions on the account itself (those have no workspace).
  const scope = [`target_id.eq.${userId}`, ...(owned.length ? [`workspace_id.in.(${owned.map((w) => w.id).join(",")})`] : [])].join(",");
  const log = await db.from("audit_log").select("id, action, actor_id, details, created_at").or(scope).order("created_at", { ascending: false }).limit(15);
  if (log.error) throw new Error(log.error.message);

  return {
    id: u.id,
    email: u.email ?? "",
    name: profile.data?.full_name || metaName(u),
    avatarUrl: (profile.data?.avatar_url as string | null) || null,
    providers: (u.app_metadata?.providers as string[] | undefined) ?? [],
    suspended: Boolean(suspension.data) || isBanned(u),
    isAdmin: admin,
    createdAt: u.created_at,
    lastSignInAt: u.last_sign_in_at ?? null,
    customTokenLimit: (profile.data?.ai_monthly_token_limit as number | null | undefined) ?? null,
    workspaces: owned.map((w): AdminWorkspace => ({ id: w.id, name: w.name, pages: w.social_accounts ?? [] })),
    activity: (log.data ?? []) as AuditRow[],
  };
}
