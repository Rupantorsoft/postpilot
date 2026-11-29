import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthErrorCard } from "./auth-error";
import { HashHandler } from "./hash-handler";
import { translateAuthError } from "@/lib/auth/errors";
import { safeNextPath } from "@/lib/auth/routes";

export const metadata: Metadata = { title: "লগইন হচ্ছে…" };

/**
 * Handles both Supabase redirect formats:
 *  - PKCE: `?code=…` (login started inside this app) → exchanged server-side
 *    by the /auth/callback/exchange route handler, which can set cookies.
 *  - Implicit: `#access_token=…` (rupantorsoft.com signup, email links) →
 *    the fragment never reaches the server, so a client component reads it.
 *  - Errors in `?error=` here, or `#error=` in the client component.
 */
export default async function AuthCallbackPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const next = safeNextPath(one(sp.next), "");

  const error = one(sp.error) ?? one(sp.error_code);
  if (error) {
    return <AuthErrorCard message={translateAuthError({ code: one(sp.error_code) ?? error, description: one(sp.error_description) })} />;
  }

  const code = one(sp.code);
  if (code) {
    const qs = new URLSearchParams({ code });
    if (next) qs.set("next", next);
    redirect(`/auth/callback/exchange?${qs.toString()}`);
  }

  return <HashHandler next={next} />;
}
