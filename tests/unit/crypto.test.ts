import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptToken, encryptToken, parseKey } from "@/lib/crypto";

const key = randomBytes(32).toString("base64");

describe("token encryption (AES-256-GCM)", () => {
  it("round-trips", () => {
    const token = "EAAG" + "x".repeat(200);
    expect(decryptToken(encryptToken(token, key), key)).toBe(token);
  });

  it("uses a fresh IV every time and hides the plaintext", () => {
    const a = encryptToken("same", key);
    const b = encryptToken("same", key);
    expect(a).not.toBe(b);
    expect(a).not.toContain("same");
    expect(a.startsWith("v1.")).toBe(true);
  });

  it("rejects tampered ciphertext", () => {
    const enc = encryptToken("secret", key);
    const parts = enc.split(".");
    const data = Buffer.from(parts[3], "base64url");
    data[0] ^= 1;
    parts[3] = data.toString("base64url");
    expect(() => decryptToken(parts.join("."), key)).toThrow();
  });

  it("rejects the wrong key and the wrong purpose (AAD)", () => {
    const enc = encryptToken("secret", key, "a");
    expect(() => decryptToken(enc, randomBytes(32).toString("base64"), "a")).toThrow();
    expect(() => decryptToken(enc, key, "b")).toThrow();
  });

  it("accepts hex keys and refuses short keys", () => {
    const hex = randomBytes(32).toString("hex");
    expect(decryptToken(encryptToken("x", hex), hex)).toBe("x");
    expect(() => parseKey("tooshort")).toThrow(/32 bytes/);
  });

  it("rejects unknown formats", () => {
    expect(() => decryptToken("v2.a.b.c", key)).toThrow(/format/);
  });
});
