import { describe, expect, it } from "vitest";
import { safeReturnTo } from "@/lib/meta/cookies";

describe("safeReturnTo", () => {
  it("allows only the known in-app destinations", () => {
    const account = "/admin/accounts/3f2b8c1e-1111-4222-8333-444455556666";
    expect(safeReturnTo("/onboarding")).toBe("/onboarding");
    expect(safeReturnTo(account)).toBe(account);
    for (const bad of [null, "https://evil.example", "//evil.example", `${account}/../x`, `${account}?a=1`, `https://evil.example${account}`, "/admin"]) {
      expect(safeReturnTo(bad)).toBe("/pages");
    }
  });
});
