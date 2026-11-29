import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv, serverEnv } from "@/lib/env";
import { deleteSocialAccounts } from "@/lib/meta/deletion";
import { parseSignedRequest } from "@/lib/meta/signed-request";
import { getAdminSupabase } from "@/lib/supabase/admin";

/**
 * Meta "Data Deletion Request" callback.
 * https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback
 */
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const payload = parseSignedRequest(form?.get("signed_request")?.toString(), serverEnv("META_APP_SECRET"));
  if (!payload) return NextResponse.json({ error: "invalid signed_request" }, { status: 400 });

  const db = getAdminSupabase();
  const code = randomBytes(9).toString("hex").toUpperCase();
  await db.from("data_deletion_requests").insert({ confirmation_code: code, fb_user_id: payload.user_id, status: "pending" });

  try {
    const accounts = await deleteSocialAccounts(db, { fbUserId: payload.user_id });
    await db
      .from("data_deletion_requests")
      .update({ status: "completed", pages_deleted: accounts.length, completed_at: new Date().toISOString() })
      .eq("confirmation_code", code);
    const workspaces = [...new Set(accounts.map((a) => a.workspace_id))];
    if (workspaces.length) {
      await db.from("audit_log").insert(
        workspaces.map((ws) => ({ workspace_id: ws, action: "meta.data_deletion", target_id: code, details: { pages: accounts.length } })),
      );
    }
  } catch (err) {
    console.error("data deletion failed", err);
    await db.from("data_deletion_requests").update({ status: "failed" }).eq("confirmation_code", code);
  }

  return NextResponse.json({ url: `${publicEnv.appUrl}/deletion-status?code=${code}`, confirmation_code: code });
}
