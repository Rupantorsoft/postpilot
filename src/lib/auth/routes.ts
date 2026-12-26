/** Paths that do not require a signed-in user. */
const PUBLIC_PREFIXES = ["/auth/", "/api/meta/", "/api/cron/", "/api/billing/return/", "/api/billing/notify/"];
const PUBLIC_EXACT = new Set(["/login", "/auth", "/deletion-status", "/account-deleted"]);

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT.has(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Accepts only same-origin relative paths for post-login redirects,
 * so `?next=` can never send a user to another site.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\r\n]/.test(next)) return fallback;
  return next;
}

/** Query parameters the login page understands. */
export const LOGIN_PARAMS = ["email", "registered", "reset", "deleted", "next"] as const;

/** True when the configured login URL is an in-app path such as "/login". */
export function isInAppLogin(loginUrl: string): boolean {
  return loginUrl.startsWith("/");
}

/**
 * Builds the URL of the external login page (rupantorsoft.com/saas/postpilot/login/),
 * carrying over only the known, safe parameters.
 */
export function buildExternalLoginUrl(loginUrl: string, params: URLSearchParams | Record<string, string | undefined>): string {
  const url = new URL(loginUrl);
  const get = (k: string) => (params instanceof URLSearchParams ? params.get(k) : params[k]) ?? undefined;
  for (const key of LOGIN_PARAMS) {
    let value = get(key);
    if (!value) continue;
    if (key === "next") value = safeNextPath(value, "") || undefined;
    if (key === "registered" || key === "reset" || key === "deleted") value = value === "1" ? "1" : undefined;
    if (key === "email" && value) value = value.slice(0, 254);
    if (value) url.searchParams.set(key, value);
  }
  return url.toString();
}
