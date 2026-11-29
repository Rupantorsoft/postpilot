import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifies and decodes a Meta `signed_request` ("<sig>.<payload>", both
 * base64url, HMAC-SHA256 with the app secret).
 * Returns null when the signature or payload is invalid.
 */
export type SignedRequestPayload = {
  algorithm: string;
  user_id: string;
  issued_at?: number;
  [key: string]: unknown;
};

export function parseSignedRequest(signedRequest: string | null | undefined, appSecret: string): SignedRequestPayload | null {
  if (!signedRequest || !appSecret) return null;
  const parts = signedRequest.split(".");
  if (parts.length !== 2) return null;
  const [encodedSig, encodedPayload] = parts;

  let payload: SignedRequestPayload;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object" || String(payload.algorithm).toUpperCase() !== "HMAC-SHA256") return null;
  if (typeof payload.user_id !== "string" || !/^\d+$/.test(payload.user_id)) return null;

  const expected = createHmac("sha256", appSecret).update(encodedPayload).digest();
  const actual = Buffer.from(encodedSig, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  return payload;
}

/** Test helper / mock: build a signed_request the same way Meta does. */
export function createSignedRequest(payload: Record<string, unknown>, appSecret: string): string {
  const encodedPayload = Buffer.from(JSON.stringify({ algorithm: "HMAC-SHA256", ...payload })).toString("base64url");
  const sig = createHmac("sha256", appSecret).update(encodedPayload).digest("base64url");
  return `${sig}.${encodedPayload}`;
}
