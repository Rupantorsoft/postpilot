import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/lib/env";
import { deleteSocialAccounts } from "@/lib/meta/deletion";
import { parseSignedRequest } from "@/lib/meta/signed-request";
import { getAdminSupabase } from "@/lib/supabase/admin";

/** Meta "Deauthorize" callback: the user removed the app from Facebook. */
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const payload = parseSignedRequest(form?.get("signed_request")?.toString(), serverEnv("META_APP_SECRET"));
  if (!payload) return NextResponse.json({ error: "invalid signed_request" }, { status: 400 });

  const db = getAdminSupabase();
  const accounts = await deleteSocialAccounts(db, { fbUserId: payload.user_id });
  const workspaces = [...new Set(accounts.map((a) => a.workspace_id))];
  if (workspaces.length) {
    await db.from("audit_log").insert(
      workspaces.map((ws) => ({ workspace_id: ws, action: "meta.deauthorize", target_id: payload.user_id, details: { pages: accounts.length } })),
    );
  }
  return NextResponse.json({ ok: true });
}
