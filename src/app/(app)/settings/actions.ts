"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/data/session";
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
 * Deletes storage files, then the auth user; every table cascades from auth.users.
 */
export async function deleteAccountAction(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const user = await requireUser();
  const typed = String(formData.get("confirmEmail") ?? "").trim().toLowerCase();
  if (!typed || typed !== user.email.toLowerCase()) {
    return { ok: false, message: "ইমেইল মেলেনি। নিশ্চিত করতে আপনার অ্যাকাউন্টের ইমেইলটি হুবহু লিখুন।" };
  }

  const admin = getAdminSupabase();
  const { data: owned } = await admin.from("workspaces").select("id").eq("owner_id", user.id);
  for (const ws of owned ?? []) await removeWorkspaceFiles(ws.id);

  // Kept without personal data, so we can prove the request was honoured.
  await admin.from("audit_log").insert({ workspace_id: null, actor_id: null, action: "account.delete", details: { workspaces: owned?.length ?? 0 } });

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { ok: false, message: "অ্যাকাউন্ট মুছে ফেলা যায়নি। আবার চেষ্টা করুন বা hello@rupantorsoft.com-এ জানান।" };

  const supabase = await getServerSupabase();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login?deleted=1");
}
