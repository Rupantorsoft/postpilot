import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/lib/env";
import { buildOAuthDialogUrl } from "@/lib/meta/graph";
import { STATE_COOKIE, cookieOptions, safeReturnTo, sealCookie } from "@/lib/meta/cookies";
import { metaRedirectUri } from "@/lib/meta/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { canEdit, requireWorkspace } from "@/lib/data/session";

/** Starts Facebook Login. State is random, bound to the user, and kept in an encrypted httpOnly cookie. */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const supabase = await getServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.redirect(new URL("/login?next=/pages", origin));

  // Connect into the workspace the user is working in (chosen in the sidebar switcher).
  const workspace = await requireWorkspace();
  const returnTo = safeReturnTo(request.nextUrl.searchParams.get("return"));
  if (!canEdit(workspace.role)) return NextResponse.redirect(new URL(`${returnTo}?meta_error=forbidden`, origin));
  const membership = { workspace_id: workspace.id };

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
    sealCookie({ state, uid: data.user.id, ws: membership.workspace_id, returnTo, exp: Date.now() + 10 * 60_000 }, "state"),
    cookieOptions(600),
  );
  return res;
}
