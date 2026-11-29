import { describe, expect, it } from "vitest";
import { GENERIC_AUTH_ERROR, translateAuthError } from "@/lib/auth/errors";

describe("translateAuthError", () => {
  it("maps by error code first", () => {
    expect(translateAuthError({ code: "invalid_credentials", message: "whatever" })).toBe("ইমেইল বা পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন।");
    expect(translateAuthError({ code: "otp_expired" })).toContain("মেয়াদ শেষ");
  });

  it("maps by message when the code is unknown", () => {
    expect(translateAuthError({ message: "Invalid login credentials" })).toContain("ইমেইল বা পাসওয়ার্ড");
    expect(translateAuthError({ message: "Email not confirmed" })).toContain("যাচাই");
    expect(translateAuthError({ message: "Password should be at least 6 characters." })).toContain("দুর্বল");
    expect(translateAuthError("Email rate limit exceeded")).toContain("অনেকবার");
    expect(translateAuthError({ message: "Failed to fetch" })).toContain("ইন্টারনেট");
  });

  it("accepts hash/query style errors", () => {
    expect(translateAuthError({ error: "access_denied", description: "Email link is invalid or has expired" })).toContain("অনুমতি");
    expect(translateAuthError({ code: "unknown", description: "Email link is invalid or has expired" })).toContain("মেয়াদ");
  });

  it("falls back to a generic Bangla message", () => {
    expect(translateAuthError({ message: "Something exotic" })).toBe(GENERIC_AUTH_ERROR);
    expect(translateAuthError(null)).toBe(GENERIC_AUTH_ERROR);
  });

  it("never leaks English text", () => {
    for (const msg of ["Invalid login credentials", "random", "User already registered"]) {
      expect(translateAuthError(msg)).toMatch(/[ঀ-৿]/);
    }
  });
});
