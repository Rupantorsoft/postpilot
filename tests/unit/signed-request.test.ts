import { describe, expect, it } from "vitest";
import { createSignedRequest, parseSignedRequest } from "@/lib/meta/signed-request";

const secret = "app-secret";

describe("parseSignedRequest", () => {
  it("accepts a correctly signed request", () => {
    const sr = createSignedRequest({ user_id: "1234567890", issued_at: 1 }, secret);
    expect(parseSignedRequest(sr, secret)).toMatchObject({ user_id: "1234567890", algorithm: "HMAC-SHA256" });
  });

  it("rejects a wrong secret or tampered payload", () => {
    const sr = createSignedRequest({ user_id: "1" }, secret);
    expect(parseSignedRequest(sr, "other")).toBeNull();
    const [sig] = sr.split(".");
    const forged = Buffer.from(JSON.stringify({ algorithm: "HMAC-SHA256", user_id: "2" })).toString("base64url");
    expect(parseSignedRequest(`${sig}.${forged}`, secret)).toBeNull();
  });

  it.each([null, "", "abc", "a.b.c", "!!!.???"])("rejects malformed input %j", (input) => {
    expect(parseSignedRequest(input, secret)).toBeNull();
  });

  it("rejects other algorithms and non-numeric user ids", () => {
    expect(parseSignedRequest(createSignedRequest({ user_id: "1", algorithm: "none" }, secret), secret)).toBeNull();
    expect(parseSignedRequest(createSignedRequest({ user_id: "abc" }, secret), secret)).toBeNull();
  });
});
