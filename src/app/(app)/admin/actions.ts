"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { isPlatformAdmin, requireAdmin } from "@/lib/data/admin";
import { deleteSocialAccounts } from "@/lib/meta/deletion";
import { checkPageTokens, type TokenCheckState } from "@/lib/meta/token-health";
import { getAdminSupabase } from "@/lib/supabase/admin";

const uuid = z.uuid();
const MAX_TOKEN_LIMIT = 100_000_000;

/** Back to the account with a notice. An id that isn't a uuid goes to the list. */
function back(accountId: unknown, notice: string): never {
  const id = uuid.safeParse(accountId);
  if (!id.success) redirect("/admin");
  revalidatePath("/admin", "layout");
  redirect(`/admin/accounts/${id.data}?notice=${notice}`);
}

/**
 * Suspends or restores an account in Post Pilot only: the login is shared with ReachFlow and BazarOS.
 * Admins can't be suspended here, so nobody can lock the team out.
 */
export async function setSuspendedAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = uuid.safeParse(formData.get("accountId"));
  const suspend = formData.get("suspend") === "1";
  if (!id.success) back(null, "error");
  if (suspend && (id.data === admin.id || (await isPlatformAdmin(id.data)))) back(id.data, "admin_protected");

  const db = getAdminSupabase();
  let { error }: { error: { message: string } | null } = suspend
    ? await db.from("postpilot_suspensions").upsert({ user_id: id.data, created_by: admin.id })
    : await db.from("postpilot_suspensions").delete().eq("user_id", id.data);
  // Accounts suspended before this table existed were banned from the shared login; restoring lifts that too.
  if (!error && !suspend) ({ error } = await db.auth.admin.updateUserById(id.data, { ban_duration: "none" }));
  if (error) {
    console.error("Admin suspend/restore failed", error.message);
    back(id.data, "error");
  }
  await audit({ workspaceId: null, actorId: admin.id, action: suspend ? "admin.suspend" : "admin.restore", targetId: id.data });
  back(id.data, suspend ? "suspended" : "restored");
}

/** Sets an account's monthly AI token limit, or returns it to the app default. */
export async function setTokenLimitAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = uuid.safeParse(formData.get("accountId"));
  if (!id.success) back(null, "error");

  let limit: number | null = null;
  if (formData.get("reset") !== "1") {
    const parsed = z.string().trim().regex(/^\d{1,9}$/).transform(Number).pipe(z.number().max(MAX_TOKEN_LIMIT)).safeParse(formData.get("limit"));
    if (!parsed.success) back(id.data, "bad_limit");
    limit = parsed.data;
  }
  const { data, error } = await getAdminSupabase().from("profiles").update({ ai_monthly_token_limit: limit }).eq("id", id.data).select("id");
  if (error || data.length === 0) {
    console.error("Admin token limit update failed", error?.message ?? "no profile");
    back(id.data, "error");
  }
  await audit({ workspaceId: null, actorId: admin.id, action: "admin.token_limit", targetId: id.data, details: { limit } });
  back(id.data, "limit_saved");
}

/** Checks the Page tokens in every workspace the account owns. */
export async function checkAccountTokensAction(accountId: string): Promise<TokenCheckState> {
  await requireAdmin();
  const at = Date.now();
  const id = uuid.safeParse(accountId);
  if (!id.success) return { ok: false, message: "অ্যাকাউন্টটি পাওয়া যায়নি।", at };
  const { data, error } = await getAdminSupabase().from("workspaces").select("id").eq("owner_id", id.data);
  if (error) return { ok: false, message: "পেজের তথ্য আনা যায়নি। আবার চেষ্টা করুন।", at };
  const result = await checkPageTokens(data.map((w) => w.id));
  revalidatePath("/admin", "layout");
  return result;
}

/** Disconnects a Page from a customer's workspace: deletes its token, posts and images. */
export async function adminDisconnectPageAction(formData: FormData) {
  const admin = await requireAdmin();
  const accountId = formData.get("accountId");
  const pageId = uuid.safeParse(formData.get("pageId"));
  if (!pageId.success) back(accountId, "error");

  const db = getAdminSupabase();
  const { data: page } = await db.from("social_accounts").select("id, page_id, page_name, workspace_id").eq("id", pageId.data).maybeSingle();
  if (!page) back(accountId, "error");
  await deleteSocialAccounts(db, { accountId: page.id });
  await audit({
    workspaceId: page.workspace_id,
    actorId: admin.id,
    action: "page.disconnect",
    targetId: page.id,
    details: { page_id: page.page_id, page_name: page.page_name, by_admin: true },
  });
  back(accountId, "disconnected");
}
