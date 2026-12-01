"use server";

import { revalidatePath } from "next/cache";
import { canEdit, requireUser, requireWorkspace } from "@/lib/data/session";
import { composerSchema } from "@/lib/posts";
import { getServerSupabase } from "@/lib/supabase/server";
import { dhakaLocalToDate } from "@/lib/time";

export type StudioSaveResult = { ok: true; id: string } | { ok: false; message: string };

/** Saves one canvas card as a draft post (never publishes). */
export async function saveStudioDraftAction(input: { caption: string; socialAccountId?: string; scheduledLocal?: string }): Promise<StudioSaveResult> {
  const [user, workspace] = await Promise.all([requireUser(), requireWorkspace()]);
  if (!canEdit(workspace.role)) return { ok: false, message: "পোস্ট তৈরি করার অনুমতি আপনার নেই।" };

  const parsed = composerSchema.safeParse({
    intent: "draft",
    caption: input.caption,
    socialAccountId: input.socialAccountId || undefined,
    scheduledLocal: input.scheduledLocal || undefined,
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "পোস্টটি সেভ করা যায়নি।" };
  const v = parsed.data;
  const when = v.scheduledLocal ? dhakaLocalToDate(v.scheduledLocal) : null;

  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("posts")
    .insert({
      workspace_id: workspace.id,
      social_account_id: v.socialAccountId ?? null,
      caption: v.caption,
      media: [],
      status: "draft",
      scheduled_at: when?.toISOString() ?? null,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, message: "পোস্ট সেভ করা যায়নি। আবার চেষ্টা করুন।" };
  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  return { ok: true, id: data.id };
}
