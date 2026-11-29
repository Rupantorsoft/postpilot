import { describe, expect, it } from "vitest";
import { isPublicPath, safeNextPath } from "@/lib/auth/routes";
import { monthGrid, startOfWeekKey, weekDays } from "@/lib/calendar";
import { composerSchema } from "@/lib/posts";
import { dateToDhakaLocal, dhakaDayKey, dhakaLocalToDate, formatBst, toBengaliDigits } from "@/lib/time";

describe("BST helpers", () => {
  it("converts Dhaka wall-clock to UTC (UTC+6, no DST)", () => {
    expect(dhakaLocalToDate("2026-12-01T09:30")?.toISOString()).toBe("2026-12-01T03:30:00.000Z");
    expect(dhakaLocalToDate("2026-07-01T00:15")?.toISOString()).toBe("2026-06-30T18:15:00.000Z");
  });
  it("round-trips and rejects invalid dates", () => {
    expect(dateToDhakaLocal(new Date("2026-12-01T03:30:00Z"))).toBe("2026-12-01T09:30");
    expect(dhakaLocalToDate("2026-02-31T10:00")).toBeNull();
    expect(dhakaLocalToDate("tomorrow")).toBeNull();
  });
  it("uses the Dhaka day for late-UTC times", () => {
    expect(dhakaDayKey(new Date("2026-12-01T19:00:00Z"))).toBe("2026-12-02");
  });
  it("formats with Bengali digits and a BST suffix", () => {
    const s = formatBst("2026-12-01T03:30:00Z");
    expect(s).toMatch(/BST$/);
    expect(s).not.toMatch(/[0-9]/);
    expect(s).toContain("১");
    expect(toBengaliDigits("2026")).toBe("২০২৬");
  });
});

describe("calendar", () => {
  it("weeks start on Saturday", () => {
    expect(startOfWeekKey("2026-12-02")).toBe("2026-11-28"); // Wed → Sat
    expect(weekDays("2026-11-28")).toHaveLength(7);
  });
  it("month grid covers the 1st and has 42 days", () => {
    const g = monthGrid("2026-12-15");
    expect(g).toHaveLength(42);
    expect(g).toContain("2026-12-01");
    expect(g).toContain("2026-12-31");
  });
});

describe("routes", () => {
  it("knows public paths", () => {
    for (const p of ["/login", "/auth/callback", "/auth/reset/update", "/api/meta/deauthorize", "/api/cron/publish", "/deletion-status"]) expect(isPublicPath(p)).toBe(true);
    for (const p of ["/dashboard", "/compose", "/settings", "/api/other", "/loginx"]) expect(isPublicPath(p)).toBe(false);
  });
  it("only allows same-origin next paths", () => {
    expect(safeNextPath("/calendar?view=list")).toBe("/calendar?view=list");
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "/a\nb"]) expect(safeNextPath(bad)).toBe("/dashboard");
  });
});

describe("composerSchema", () => {
  const page = "5f0c1d1e-8c1a-4a4b-9a4e-0e1a2b3c4d5e";
  const future = dateToDhakaLocal(new Date(Date.now() + 3_600_000));
  it("accepts a valid schedule", () => {
    expect(composerSchema.safeParse({ intent: "schedule", socialAccountId: page, caption: "হ্যালো", scheduledLocal: future }).success).toBe(true);
  });
  it("requires page, time in the future, and content", () => {
    const r = composerSchema.safeParse({ intent: "schedule", caption: "", scheduledLocal: "2020-01-01T10:00" });
    expect(r.success).toBe(false);
    const msgs = r.error!.issues.map((i) => i.message).join(" ");
    expect(msgs).toContain("পেজ");
    expect(msgs).toContain("পেরিয়ে");
    expect(msgs).toContain("ক্যাপশন");
  });
  it("allows drafts without page or time", () => {
    expect(composerSchema.safeParse({ intent: "draft", caption: "idea" }).success).toBe(true);
  });
  it("allows publish-now without a time", () => {
    expect(composerSchema.safeParse({ intent: "schedule", socialAccountId: page, caption: "x", publishNow: true }).success).toBe(true);
  });
});
