"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/data/session";
import { AVATAR_BUCKET, AVATAR_MAX_BYTES, AVATAR_TYPES } from "@/lib/avatar";
import { MEDIA_BUCKET } from "@/lib/media";
import { TIMEZONES } from "@/lib/timezones";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";

export type SettingsState = { ok: boolean; message: string } | null;

const profileSchema = z.object({
  fullName: z.string().trim().min(1, "নাম লিখুন।").max(100, "নাম সর্বোচ্চ ১০০ অক্ষরের হতে পারে।"),
  timezone: z.enum(TIMEZONES, { message: "টাইমজোনটি সঠিক নয়।" }),
});

export async function updateProfileAction(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse({ fullName: formData.get("fullName"), timezone: formData.get("timezone") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const supabase = await getServerSupabase();
  const { error } = await supabase.from("profiles").update({ full_name: parsed.data.fullName, timezone: parsed.data.timezone }).eq("id", user.id);
  if (error) return { ok: false, message: "সেভ করা যায়নি। আবার চেষ্টা করুন।" };
  revalidatePath("/", "layout");
  return { ok: true, message: "প্রোফাইল আপডেট হয়েছে।" };
}

export type AvatarState = { ok: boolean; message: string; url?: string | null } | null;

const EXT: Record<(typeof AVATAR_TYPES)[number], string> = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" };

/** Removes the user's stored photos, except `keep`. */
async function removeAvatarFiles(userId: string, keep?: string) {
  const storage = getAdminSupabase().storage.from(AVATAR_BUCKET);
  const { data } = await storage.list(userId, { limit: 100 });
  const old = (data ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await storage.remove(old);
}

/**
 * Settings → Profile photo. The browser has already cropped and shrunk the
 * image; this re-checks type and size, stores it under the user's folder
 * with the service role, and points profiles.avatar_url at it.
 */
export async function uploadAvatarAction(formData: FormData): Promise<AvatarState> {
  const user = await requireUser();
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "একটি ছবি বেছে নিন।" };
  const type = file.type as (typeof AVATAR_TYPES)[number];
  if (!AVATAR_TYPES.includes(type)) return { ok: false, message: "শুধু JPG, PNG বা WebP ছবি দেওয়া যাবে।" };
  if (file.size > AVATAR_MAX_BYTES) return { ok: false, message: "ছবিটি ১ MB-এর বেশি বড়।" };

  const path = `${user.id}/${crypto.randomUUID()}.${EXT[type]}`;
  const storage = getAdminSupabase().storage.from(AVATAR_BUCKET);
  const { error: upErr } = await storage.upload(path, file, { contentType: type, cacheControl: "31536000", upsert: false });
  if (upErr) {
    console.error("avatar upload failed", upErr.message);
    return { ok: false, message: "ছবি আপলোড করা যায়নি। আবার চেষ্টা করুন।" };
  }
  const url = storage.getPublicUrl(path).data.publicUrl;
  const supabase = await getServerSupabase();
  const { error } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", user.id);
  if (error) {
    await storage.remove([path]);
    return { ok: false, message: "ছবি সেভ করা যায়নি। আবার চেষ্টা করুন।" };
  }
  await removeAvatarFiles(user.id, path);
  revalidatePath("/", "layout");
  return { ok: true, message: "প্রোফাইল ছবি আপডেট হয়েছে।", url };
}

export async function removeAvatarAction(): Promise<AvatarState> {
  const user = await requireUser();
  const supabase = await getServerSupabase();
  const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", user.id);
  if (error) return { ok: false, message: "ছবি সরানো যায়নি। আবার চেষ্টা করুন।" };
  await removeAvatarFiles(user.id);
  revalidatePath("/", "layout");
  return { ok: true, message: "প্রোফাইল ছবি সরানো হয়েছে।", url: null };
}

async function removeWorkspaceFiles(workspaceId: string) {
  const storage = getAdminSupabase().storage.from(MEDIA_BUCKET);
  for (;;) {
    const { data } = await storage.list(workspaceId, { limit: 1000 });
    if (!data?.length) return;
    const { error } = await storage.remove(data.map((f) => `${workspaceId}/${f.name}`));
    if (error || data.length < 1000) return;
  }
}

/**
 * Settings → Account → Delete account (promised on rupantorsoft.com/data-deletion).
 *
 * The login is shared with ReachFlow, BazarOS and the website. When one of them
 * still uses it, only Post Pilot's own data goes: deleting the auth user would
 * also delete a ReachFlow wallet. Otherwise the auth user is deleted and every
 * table cascades from it. The storage files go last.
 */
export async function deleteAccountAction(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const user = await requireUser();
  const typed = String(formData.get("confirmEmail") ?? "").trim().toLowerCase();
  if (!typed || typed !== user.email.toLowerCase()) {
    return { ok: false, message: "ইমেইল মেলেনি। নিশ্চিত করতে আপনার অ্যাকাউন্টের ইমেইলটি হুবহু লিখুন।" };
  }

  const admin = getAdminSupabase();
  const { data: owned } = await admin.from("workspaces").select("id").eq("owner_id", user.id);
  const used = await admin.rpc("postpilot_login_used_elsewhere", { p_user: user.id });
  if (used.error) console.error("Shared login check failed", used.error.message);
  const keepLogin = used.error ? true : used.data !== false; // When in doubt, never delete the shared login.
  const { error } = keepLogin ? await admin.rpc("postpilot_delete_data", { p_user: user.id }) : await admin.auth.admin.deleteUser(user.id);
  if (error) return { ok: false, message: "অ্যাকাউন্ট মুছে ফেলা যায়নি। আবার চেষ্টা করুন বা hello@rupantorsoft.com-এ জানান।" };

  // Files go only once the account is really gone, so a failed deletion loses nothing.
  for (const ws of owned ?? []) await removeWorkspaceFiles(ws.id);
  await removeAvatarFiles(user.id);
  // Kept without personal data, so we can prove the request was honoured.
  await admin.from("audit_log").insert({ workspace_id: null, actor_id: null, action: "account.delete", details: { workspaces: owned?.length ?? 0, login_kept: keepLogin } });

  const supabase = await getServerSupabase();
  await supabase.auth.signOut({ scope: "local" });
  redirect(keepLogin ? "/account-deleted?login=kept" : "/account-deleted");
}
