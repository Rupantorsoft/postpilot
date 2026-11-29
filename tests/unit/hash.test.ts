import { describe, expect, it } from "vitest";
import { parseAuthHash } from "@/lib/auth/hash";

describe("parseAuthHash", () => {
  it("parses an implicit-flow session fragment", () => {
    expect(parseAuthHash("#access_token=aaa.bbb.ccc&expires_at=1&expires_in=3600&refresh_token=rrr&token_type=bearer&type=signup")).toEqual({
      kind: "session",
      accessToken: "aaa.bbb.ccc",
      refreshToken: "rrr",
      expiresIn: 3600,
      type: "signup",
    });
  });

  it("works without the leading #", () => {
    expect(parseAuthHash("access_token=a&refresh_token=b")).toMatchObject({ kind: "session", accessToken: "a", refreshToken: "b", expiresIn: null, type: null });
  });

  it("recognises recovery links", () => {
    expect(parseAuthHash("#access_token=a&refresh_token=b&type=recovery")).toMatchObject({ type: "recovery" });
  });

  it("parses error fragments with URL-encoded descriptions", () => {
    expect(parseAuthHash("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired")).toEqual({
      kind: "error",
      error: "access_denied",
      errorCode: "otp_expired",
      description: "Email link is invalid or has expired",
    });
  });

  it("prefers the error over any tokens", () => {
    expect(parseAuthHash("#error=server_error&access_token=a&refresh_token=b").kind).toBe("error");
  });

  it.each([null, undefined, "", "#", "#foo=bar", "#access_token=only"])("returns empty for %j", (input) => {
    expect(parseAuthHash(input)).toEqual({ kind: "empty" });
  });

  it("ignores a non-numeric expires_in", () => {
    expect(parseAuthHash("#access_token=a&refresh_token=b&expires_in=soon")).toMatchObject({ expiresIn: null });
  });
});
