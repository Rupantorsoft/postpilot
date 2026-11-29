import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { GraphError } from "@/lib/meta/graph";
import { PENDING_COOKIE, STATE_COOKIE, cookieOptions, openCookie, sealCookie, type OAuthState } from "@/lib/meta/cookies";
import { getGraph, metaRedirectUri } from "@/lib/meta/server";
import { getServerSupabase } from "@/lib/supabase/server";

function sameState(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Facebook redirects here with ?code&state (or ?error). */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const params = request.nextUrl.searchParams;
  const saved = openCookie<OAuthState>(request.cookies.get(STATE_COOKIE)?.value, "state");
  const returnTo = saved?.returnTo ?? "/pages";

  const back = (error: string) => {
    const res = NextResponse.redirect(new URL(`${returnTo}?meta_error=${error}`, origin));
    res.cookies.delete(STATE_COOKIE);
    return res;
  };

  // CSRF: the state must match the one we issued to this browser.
  const state = params.get("state");
  if (!saved || !state || !sameState(state, saved.state)) return back("state");

  const supabase = await getServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user || data.user.id !== saved.uid) return back("state");

  if (params.get("error")) return back("cancelled");
  const code = params.get("code");
  if (!code) return back("cancelled");

  try {
    const graph = getGraph();
    const short = await graph.exchangeCode(code, metaRedirectUri());
    const long = await graph.exchangeLongLived(short.access_token);
    const me = await graph.me(long.access_token);

    const res = NextResponse.redirect(new URL(`/pages/select?return=${encodeURIComponent(returnTo)}`, origin));
    res.cookies.delete(STATE_COOKIE);
    res.cookies.set(
      PENDING_COOKIE,
      sealCookie({ uid: saved.uid, ws: saved.ws, fbUserId: me.id, userToken: long.access_token, returnTo, exp: Date.now() + 15 * 60_000 }, "pending"),
      cookieOptions(900),
    );
    return res;
  } catch (err) {
    console.error("Meta OAuth exchange failed", err instanceof GraphError ? `${err.kind} ${err.code}` : err);
    return back("exchange");
  }
}
