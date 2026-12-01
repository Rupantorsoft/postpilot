"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { ACTIVE_WORKSPACE_COOKIE, listWorkspaces, requireUser } from "@/lib/data/session";
import { getAdminSupabase } from "@/lib/supabase/admin";

const MAX_OWNED_WORKSPACES = 10;

async function setActive(id: string) {
  (await cookies()).set(ACTIVE_WORKSPACE_COOKIE, id, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
}

/** Only same-app paths; never "//host" or absolute URLs. */
function safeNext(value: FormDataEntryValue | null, fallback: string) {
  const v = typeof value === "string" ? value : "";
  return v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") ? v : fallback;
}

/** Makes a workspace the active one and goes to `next` (default: that workspace's page). */
export async function openWorkspaceAction(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) redirect("/workspaces");
  const all = await listWorkspaces();
  if (!all.some((w) => w.id === id.data)) redirect("/workspaces?error=notfound");
  await setActive(id.data);
  redirect(safeNext(formData.get("next"), `/workspaces/${id.data}`));
}

export type CreateWorkspaceState = { message: string } | null;

const nameSchema = z.string().trim().min(1, "একটি নাম দিন।").max(60, "নাম সর্বোচ্চ ৬০ অক্ষরের হতে পারে।");

/**
 * Users cannot insert workspaces directly (no insert grant), so this runs
 * with the service role after checking the signed-in user, like page connects.
 */
export async function createWorkspaceAction(_prev: CreateWorkspaceState, formData: FormData): Promise<CreateWorkspaceState> {
  const user = await requireUser();
  const name = nameSchema.safeParse(formData.get("name"));
  if (!name.success) return { message: name.error.issues[0]?.message ?? "নামটি সঠিক নয়।" };

  const owned = (await listWorkspaces()).filter((w) => w.isOwner).length;
  if (owned >= MAX_OWNED_WORKSPACES) return { message: `সর্বোচ্চ ${MAX_OWNED_WORKSPACES}টি ওয়ার্কস্পেস তৈরি করা যায়।` };

  const admin = getAdminSupabase();
  const { data: ws, error } = await admin.from("workspaces").insert({ name: name.data, owner_id: user.id }).select("id").single();
  if (error || !ws) return { message: "ওয়ার্কস্পেস তৈরি করা যায়নি। আবার চেষ্টা করুন।" };
  const { error: memberError } = await admin.from("workspace_members").insert({ workspace_id: ws.id, user_id: user.id, role: "owner" });
  if (memberError) {
    await admin.from("workspaces").delete().eq("id", ws.id);
    return { message: "ওয়ার্কস্পেস তৈরি করা যায়নি। আবার চেষ্টা করুন।" };
  }
  await audit({ workspaceId: ws.id, actorId: user.id, action: "workspace.create", targetId: ws.id });
  await setActive(ws.id);
  redirect(`/workspaces/${ws.id}?created=1`);
}
