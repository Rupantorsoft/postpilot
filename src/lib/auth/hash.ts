/**
 * Parses the URL fragment Supabase uses for the implicit flow, e.g.
 *   #access_token=…&refresh_token=…&expires_in=3600&token_type=bearer&type=signup
 *   #error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid
 * Pure function so it can be unit tested without a browser.
 */
export type AuthHashResult =
  | {
      kind: "session";
      accessToken: string;
      refreshToken: string;
      expiresIn: number | null;
      type: string | null;
    }
  | { kind: "error"; error: string; errorCode: string | null; description: string | null }
  | { kind: "empty" };

export function parseAuthHash(hash: string | null | undefined): AuthHashResult {
  const raw = (hash ?? "").replace(/^#/, "").trim();
  if (!raw) return { kind: "empty" };

  const params = new URLSearchParams(raw);

  const error = params.get("error") ?? params.get("error_code");
  if (error) {
    return {
      kind: "error",
      error,
      errorCode: params.get("error_code"),
      description: params.get("error_description"),
    };
  }

  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  if (accessToken && refreshToken) {
    const expiresRaw = params.get("expires_in");
    const expiresIn = expiresRaw && /^\d+$/.test(expiresRaw) ? Number(expiresRaw) : null;
    return { kind: "session", accessToken, refreshToken, expiresIn, type: params.get("type") };
  }

  return { kind: "empty" };
}
