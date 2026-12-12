import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { redirectInApp } from "@/lib/redirect-in-app";
import { serverEnv } from "@/lib/env";
import { buildOAuthDialogUrl } from "@/lib/meta/graph";
import { STATE_COOKIE, cookieOptions, safeReturnTo, sealCookie } from "@/lib/meta/cookies";
import { metaRedirectUri } from "@/lib/meta/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/data/admin";
import { canEdit, requireWorkspace } from "@/lib/data/session";

/** Starts Facebook Login. State is random, bound to the user, and kept in an encrypted httpOnly cookie. */
export async function GET(request: NextRequest) {
  const supabase = await getServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return redirectInApp("/login?next=/pages");

  // A platform admin may name any workspace; everyone else connects into the one they are working in.
  const target = request.nextUrl.searchParams.get("workspace");
  let workspaceId: string;
  let returnTo: string;
  if (target) {
    if (!z.uuid().safeParse(target).success || !(await isPlatformAdmin(data.user.id))) return redirectInApp("/pages?meta_error=forbidden");
    const { data: ws } = await getAdminSupabase().from("workspaces").select("id, owner_id").eq("id", target).maybeSingle();
    if (!ws) return redirectInApp("/admin");
    workspaceId = ws.id;
    returnTo = safeReturnTo(`/admin/accounts/${ws.owner_id}`);
  } else {
    const workspace = await requireWorkspace();
    returnTo = safeReturnTo(request.nextUrl.searchParams.get("return"));
    if (!canEdit(workspace.role)) return redirectInApp(`${returnTo}?meta_error=forbidden`);
    workspaceId = workspace.id;
  }

  const state = randomBytes(24).toString("base64url");
  const url = buildOAuthDialogUrl({
    dialogBaseUrl: serverEnv("META_OAUTH_DIALOG_BASE_URL"),
    version: serverEnv("META_GRAPH_VERSION"),
    appId: serverEnv("META_APP_ID"),
    redirectUri: metaRedirectUri(),
    state,
  });

  const res = NextResponse.redirect(url);
  res.cookies.set(
    STATE_COOKIE,
    sealCookie({ state, uid: data.user.id, ws: workspaceId, returnTo, admin: Boolean(target), exp: Date.now() + 10 * 60_000 }, "state"),
    cookieOptions(600),
  );
  return res;
}
