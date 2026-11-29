/** Paths that do not require a signed-in user. */
const PUBLIC_PREFIXES = ["/auth/", "/api/meta/", "/api/cron/"];
const PUBLIC_EXACT = new Set(["/login", "/auth", "/deletion-status"]);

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
