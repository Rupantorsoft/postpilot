"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { decryptToken, encryptToken } from "@/lib/crypto";
import { canEdit, requireUser, requireWorkspace } from "@/lib/data/session";
import { serverEnv } from "@/lib/env";
import { PENDING_COOKIE, openCookie, safeReturnTo, type PendingConnection } from "@/lib/meta/cookies";
import { deleteSocialAccounts } from "@/lib/meta/deletion";
import { GraphError } from "@/lib/meta/graph";
import { getGraph } from "@/lib/meta/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";

export type ActionState = { ok: boolean; message: string } | null;

/** Saves the Pages the user ticked on /pages/select. Tokens are re-fetched server-side, never taken from the form. */
export async function savePagesAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const workspace = await requireWorkspace();
  if (!canEdit(workspace.role)) return { ok: false, message: "পেজ কানেক্ট করার অনুমতি আপনার নেই।" };

  const jar = await cookies();
  const pending = openCookie<PendingConnection>(jar.get(PENDING_COOKIE)?.value, "pending");
  if (!pending || pending.uid !== user.id || pending.ws !== workspace.id) {
    return { ok: false, message: "সংযোগের সময় পেরিয়ে গেছে। আবার \"Facebook পেজ কানেক্ট করুন\" চাপুন।" };
  }

  const selected = new Set(formData.getAll("pageId").map(String));
  if (selected.size === 0) return { ok: false, message: "অন্তত একটি পেজ বেছে নিন।" };

  let pages;
  try {
    pages = await getGraph().listPages(pending.userToken);
  } catch {
    return { ok: false, message: "Facebook থেকে পেজের তালিকা আনা যায়নি। আবার চেষ্টা করুন।" };
  }

  const key = serverEnv("TOKEN_ENCRYPTION_KEY");
  const rows = pages
    .filter((p) => selected.has(p.id) && p.canPublish)
    .map((p) => ({
      workspace_id: workspace.id,
      provider: "facebook",
      fb_user_id: pending.fbUserId,
      page_id: p.id,
      page_name: p.name,
      page_picture_url: p.pictureUrl,
      encrypted_page_token: encryptToken(p.accessToken, key),
      token_status: "active",
      token_checked_at: new Date().toISOString(),
      connected_by: user.id,
    }));
  if (rows.length === 0) return { ok: false, message: "বেছে নেওয়া পেজগুলোতে পোস্ট করার অনুমতি নেই।" };

  const { data, error } = await getAdminSupabase()
    .from("social_accounts")
    .upsert(rows, { onConflict: "workspace_id,provider,page_id" })
    .select("id, page_id");
  if (error) return { ok: false, message: "পেজ সেভ করা যায়নি। আবার চেষ্টা করুন।" };

  for (const row of data ?? []) {
    await audit({ workspaceId: workspace.id, actorId: user.id, action: "page.connect", targetId: row.id, details: { page_id: row.page_id } });
  }
  jar.delete(PENDING_COOKIE);
  revalidatePath("/pages");
  redirect(`${safeReturnTo(pending.returnTo)}?connected=${rows.length}`);
}

/** Disconnect: deletes the Page token, its posts and their images. */
export async function disconnectPageAction(formData: FormData) {
  const user = await requireUser();
  const workspace = await requireWorkspace();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success || !canEdit(workspace.role)) redirect("/pages?meta_error=forbidden");

  // RLS check: the Page must be visible to this user in this workspace.
  const supabase = await getServerSupabase();
  const { data: page } = await supabase.from("social_accounts").select("id, page_id, page_name").eq("id", id.data).eq("workspace_id", workspace.id).maybeSingle();
  if (!page) redirect("/pages?meta_error=forbidden");

  await deleteSocialAccounts(getAdminSupabase(), { accountId: page.id });
  await audit({ workspaceId: workspace.id, actorId: user.id, action: "page.disconnect", targetId: page.id, details: { page_id: page.page_id, page_name: page.page_name } });
  revalidatePath("/pages");
  redirect("/pages?disconnected=1");
}

/** Token health: asks Graph whether each Page token still works. */
export async function checkTokensAction() {
  const workspace = await requireWorkspace();
  const db = getAdminSupabase();
  const { data: accounts } = await db.from("social_accounts").select("id, page_id, encrypted_page_token").eq("workspace_id", workspace.id);
  const key = serverEnv("TOKEN_ENCRYPTION_KEY");
  const graph = getGraph();
  for (const a of accounts ?? []) {
    let status: "active" | "expired" = "active";
    try {
      await graph.checkPageToken(a.page_id, decryptToken(a.encrypted_page_token, key));
    } catch (err) {
      if (err instanceof GraphError && (err.kind === "token_expired" || err.kind === "permission")) status = "expired";
      else continue; // transient: leave status unchanged
    }
    await db.from("social_accounts").update({ token_status: status, token_checked_at: new Date().toISOString() }).eq("id", a.id);
  }
  revalidatePath("/pages");
  redirect("/pages?checked=1");
}
