import "server-only";

import { decryptToken, encryptToken } from "@/lib/crypto";
import { serverEnv } from "@/lib/env";

/** Encrypted, short-lived cookies used during the Facebook OAuth dance. */
export const STATE_COOKIE = "pp_meta_state";
export const PENDING_COOKIE = "pp_meta_pending";

export type OAuthState = { state: string; uid: string; ws: string; returnTo: string; exp: number };
export type PendingConnection = { uid: string; ws: string; fbUserId: string; userToken: string; returnTo: string; exp: number };

export function sealCookie(value: OAuthState | PendingConnection, purpose: string): string {
  return encryptToken(JSON.stringify(value), serverEnv("TOKEN_ENCRYPTION_KEY"), `cookie:${purpose}`);
}

export function openCookie<T extends { exp: number }>(raw: string | undefined, purpose: string): T | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(decryptToken(raw, serverEnv("TOKEN_ENCRYPTION_KEY"), `cookie:${purpose}`)) as T;
    return value.exp > Date.now() ? value : null;
  } catch {
    return null;
  }
}

export const cookieOptions = (maxAgeSeconds: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: maxAgeSeconds,
});

export function safeReturnTo(v: string | null | undefined): "/onboarding" | "/pages" {
  return v === "/onboarding" ? "/onboarding" : "/pages";
}
