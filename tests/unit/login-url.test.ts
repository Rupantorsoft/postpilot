import { describe, expect, it } from "vitest";
import { buildExternalLoginUrl, isInAppLogin } from "@/lib/auth/routes";

const LOGIN = "https://rupantorsoft.com/saas/postpilot/login/";

describe("external login URL", () => {
  it("detects in-app login paths", () => {
    expect(isInAppLogin("/login")).toBe(true);
    expect(isInAppLogin(LOGIN)).toBe(false);
  });

  it("carries over the signup handoff parameters", () => {
    expect(buildExternalLoginUrl(LOGIN, { email: "a@b.com", registered: "1" })).toBe(`${LOGIN}?email=a%40b.com&registered=1`);
  });

  it("keeps a safe next path and drops unsafe ones", () => {
    expect(buildExternalLoginUrl(LOGIN, new URLSearchParams("next=/calendar?view=list"))).toBe(`${LOGIN}?next=%2Fcalendar%3Fview%3Dlist`);
    expect(buildExternalLoginUrl(LOGIN, { next: "https://evil.com" })).toBe(LOGIN);
    expect(buildExternalLoginUrl(LOGIN, { next: "//evil.com" })).toBe(LOGIN);
  });

  it("drops unknown parameters and normalises flags", () => {
    expect(buildExternalLoginUrl(LOGIN, { deleted: "1", foo: "bar", reset: "yes" })).toBe(`${LOGIN}?deleted=1`);
  });
});
