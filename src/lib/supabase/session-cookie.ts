import { publicEnv } from "@/lib/env";
import { BASE_PATH, withBase } from "@/lib/base-path";

/**
 * Which login Post Pilot uses. The shared one lives in the website repository (console/, served at /auth): one
 * HttpOnly cookie for the whole of rupantorsoft.com, which page scripts can't read.
 * NEXT_PUBLIC_SHARED_SESSION=off (and a new deployment) goes back to Post Pilot's own session on
 * NEXT_PUBLIC_LOGIN_URL. On localhost that is the default, because local development and e2e run without the console;
 * "on" uses the shared login there too.
 */
const setting = process.env.NEXT_PUBLIC_SHARED_SESSION;
export const SHARED_SESSION = setting ? setting !== "off" : new URL(publicEnv.appUrl).hostname !== "localhost";

/** The same cookie as SESSION_COOKIE in the website's console/src/lib/config.ts. Keep the two in step. */
const SHARED_COOKIE_OPTIONS = {
  name: "rs-session",
  path: "/",
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  ...(process.env.SESSION_COOKIE_DOMAIN ? { domain: process.env.SESSION_COOKIE_DOMAIN } : {}),
} as const;

/** Undefined means the default cookie of @supabase/ssr, sb-<project>-auth-token. */
export const sessionCookieOptions = SHARED_SESSION ? SHARED_COOKIE_OPTIONS : undefined;

/** Post Pilot's own session cookies, whole or in parts, among these names. The shared login doesn't use them. */
export const ownSessionCookies = (names: string[]) => names.filter((name) => /^sb-[a-z0-9]+-auth-token(\.\d+|-code-verifier)?$/.test(name));

/** Where log out forms post to. The console's address ends the login for every product in this browser. */
export const SIGN_OUT_PATH = SHARED_SESSION ? "/auth/logout" : withBase("/auth/signout");

/** The shared login page, coming back to an in-app path. Without one, /auth/continue picks the first screen. */
export function sharedLoginUrl(next?: string): string {
  const url = new URL("/auth/login", publicEnv.appUrl);
  url.searchParams.set("next", `${BASE_PATH}${next || "/auth/continue"}`);
  return url.toString();
}
