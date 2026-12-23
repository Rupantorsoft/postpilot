"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { canEdit, requireUser, requireWorkspace } from "@/lib/data/session";
import { MEDIA_BUCKET } from "@/lib/media";
import { composerSchema } from "@/lib/posts";
import { getServerSupabase } from "@/lib/supabase/server";
import { dhakaLocalToDate } from "@/lib/time";
import { removeMediaForPosts } from "@/lib/meta/deletion";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { z } from "zod";

export type ComposerState = { ok: false; message: string; fieldErrors?: Record<string, string> } | null;

const str = (v: FormDataEntryValue | null) => (typeof v === "string" && v !== "" ? v : undefined);

async function pageIsActive(workspaceId: string, socialAccountId: string | null | undefined): Promise<boolean> {
  if (!socialAccountId) return false;
  const supabase = await getServerSupabase();
  const { data } = await supabase.from("social_accounts").select("token_status").eq("id", socialAccountId).eq("workspace_id", workspaceId).maybeSingle();
  return data?.token_status === "active";
}

export async function savePostAction(_prev: ComposerState, formData: FormData): Promise<ComposerState> {
  const user = await requireUser();
  const workspace = await requireWorkspace();
  if (!canEdit(workspace.role)) return { ok: false, message: "পোস্ট তৈরি বা এডিট করার অনুমতি আপনার নেই।" };

  const parsed = composerSchema.safeParse({
    id: str(formData.get("id")),
    intent: formData.get("intent") === "schedule" ? "schedule" : "draft",
    socialAccountId: str(formData.get("socialAccountId")),
    caption: String(formData.get("caption") ?? ""),
    firstComment: str(formData.get("firstComment")),
    mediaPath: str(formData.get("mediaPath")),
    mediaMime: str(formData.get("mediaMime")),
    publishNow: formData.get("publishNow") === "on",
    scheduledLocal: str(formData.get("scheduledLocal")),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, message: "ফর্মে কিছু ভুল আছে। লাল চিহ্নিত ঘরগুলো দেখুন।", fieldErrors };
  }
  const v = parsed.data;

  // Uploaded files must live in this workspace's folder.
  if (v.mediaPath && !v.mediaPath.startsWith(`${workspace.id}/`)) {
    return { ok: false, message: "ছবির ফাইলটি সঠিক নয়। আবার আপলোড করুন।" };
  }

  // Never queue a post that is bound to fail.
  if (v.intent === "schedule" && !(await pageIsActive(workspace.id, v.socialAccountId))) {
    const message = "এই পেজের Facebook অনুমতির মেয়াদ শেষ। আগে পেজটি আবার কানেক্ট করুন।";
    return { ok: false, message, fieldErrors: { socialAccountId: message } };
  }

  const scheduledAt =
    v.intent === "schedule" ? (v.publishNow ? new Date() : dhakaLocalToDate(v.scheduledLocal ?? "")) : v.scheduledLocal ? dhakaLocalToDate(v.scheduledLocal) : null;

  const record = {
    workspace_id: workspace.id,
    social_account_id: v.socialAccountId ?? null,
    caption: v.caption,
    first_comment: v.firstComment ?? null,
    media: v.mediaPath ? [{ path: v.mediaPath, type: "image", mime: v.mediaMime }] : [],
    status: v.intent === "schedule" ? "scheduled" : "draft",
    scheduled_at: scheduledAt?.toISOString() ?? null,
  };

  const supabase = await getServerSupabase();
  if (v.id) {
    const { data: existing } = await supabase.from("posts").select("id, status, media").eq("id", v.id).eq("workspace_id", workspace.id).maybeSingle();
    if (!existing) return { ok: false, message: "পোস্টটি খুঁজে পাওয়া যায়নি।" };
    if (existing.status === "publishing" || existing.status === "published") {
      return { ok: false, message: "পাবলিশ হয়ে যাওয়া পোস্ট আর এডিট করা যায় না। চাইলে ডুপ্লিকেট করুন।" };
    }
    const { error } = await supabase.from("posts").update(record).eq("id", v.id);
    if (error) return { ok: false, message: "পোস্ট সেভ করা যায়নি। আবার চেষ্টা করুন।" };
    // Remove an image that was replaced or removed.
    const oldPaths = ((existing.media as Array<{ path: string }>) ?? []).map((m) => m.path).filter((p) => p !== v.mediaPath);
    if (oldPaths.length) await supabase.storage.from(MEDIA_BUCKET).remove(oldPaths);
  } else {
    const { error } = await supabase.from("posts").insert({ ...record, created_by: user.id });
    if (error) return { ok: false, message: "পোস্ট সেভ করা যায়নি। আবার চেষ্টা করুন।" };
  }

  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  redirect(`/calendar?view=list&saved=${record.status}`);
}

const idSchema = z.string().uuid();

async function loadOwnPost(formData: FormData) {
  const workspace = await requireWorkspace();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success || !canEdit(workspace.role)) redirect("/calendar?error=forbidden");
  const supabase = await getServerSupabase();
  const { data: post } = await supabase.from("posts").select("*").eq("id", id.data).eq("workspace_id", workspace.id).maybeSingle();
  if (!post) redirect("/calendar?error=notfound");
  return { supabase, post, workspace };
}

function backTo(formData: FormData, flag: string) {
  const ret = String(formData.get("return") ?? "/calendar?view=list");
  const safe = ret.startsWith("/calendar") || ret.startsWith("/dashboard") ? ret : "/calendar?view=list";
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  redirect(`${safe}${safe.includes("?") ? "&" : "?"}done=${flag}`);
}

export async function cancelPostAction(formData: FormData) {
  const { supabase, post } = await loadOwnPost(formData);
  if (!["draft", "approved", "scheduled", "failed"].includes(post.status)) redirect("/calendar?error=state");
  // The publisher may have picked the post up since it was loaded; the database then refuses the change.
  const { data: changed, error } = await supabase.from("posts").update({ status: "cancelled" }).eq("id", post.id).select("id");
  if (error || !changed.length) redirect("/calendar?view=list&error=state");
  backTo(formData, "cancelled");
}

export async function duplicatePostAction(formData: FormData) {
  const user = await requireUser();
  const { supabase, post, workspace } = await loadOwnPost(formData);
  // Copy the image so deleting one post never breaks the other.
  let media: unknown[] = [];
  const first = (post.media as Array<{ path: string; type: string; mime?: string }>)[0];
  if (first) {
    const ext = first.path.split(".").pop();
    const newPath = `${workspace.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(MEDIA_BUCKET).copy(first.path, newPath);
    if (error) redirect("/calendar?view=list&error=copy");
    media = [{ ...first, path: newPath }];
  }
  const { error: insertError } = await supabase.from("posts").insert({
    workspace_id: workspace.id,
    social_account_id: post.social_account_id,
    caption: post.caption,
    first_comment: post.first_comment,
    media,
    status: "draft",
    scheduled_at: null,
    created_by: user.id,
  });
  if (insertError) {
    await removeMediaForPosts(getAdminSupabase(), [{ media }]);
    redirect("/calendar?view=list&error=copy");
  }
  backTo(formData, "duplicated");
}

export async function reschedulePostAction(formData: FormData) {
  const { supabase, post, workspace } = await loadOwnPost(formData);
  const when = dhakaLocalToDate(String(formData.get("scheduledLocal") ?? ""));
  if (!when || when.getTime() < Date.now() - 60_000) redirect("/calendar?view=list&error=time");
  if (!post.social_account_id) redirect(`/compose?id=${post.id}`);
  if (post.status === "publishing" || post.status === "published") redirect("/calendar?error=state");
  if (!(await pageIsActive(workspace.id, post.social_account_id))) redirect("/calendar?view=list&error=page");
  const { data: changed, error } = await supabase.from("posts").update({ status: "scheduled", scheduled_at: when.toISOString() }).eq("id", post.id).select("id");
  if (error || !changed.length) redirect("/calendar?view=list&error=state");
  backTo(formData, "rescheduled");
}

export async function deletePostAction(formData: FormData) {
  const user = await requireUser();
  const { supabase, post, workspace } = await loadOwnPost(formData);
  if (post.status === "publishing") redirect("/calendar?error=state");
  // Row first: if the publisher has just claimed the post, its image must stay.
  const { data: deleted, error } = await supabase.from("posts").delete().eq("id", post.id).neq("status", "publishing").select("id");
  if (error || !deleted.length) redirect("/calendar?view=list&error=state");
  await removeMediaForPosts(getAdminSupabase(), [post]);
  await audit({ workspaceId: workspace.id, actorId: user.id, action: "post.delete", targetId: post.id, details: { status: post.status } });
  backTo(formData, "deleted");
}
