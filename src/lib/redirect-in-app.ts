import { NextResponse } from "next/server";
import { withBase } from "@/lib/base-path";

/**
 * Redirects to an in-app path with a relative Location header. Behind the
 * website's rewrite this app sees its own *.vercel.app host, so an absolute
 * URL built from the request would leave rupantorsoft.com (and its cookies).
 * The browser resolves a relative Location against the address it asked for.
 */
export function redirectInApp(path: string, status = 307) {
  return new NextResponse(null, { status, headers: { Location: withBase(path) } });
}
