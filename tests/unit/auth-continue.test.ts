import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = { signedIn: true, pages: 0, metadata: {} as Record<string, unknown>, saveFails: false };

vi.mock("@/lib/supabase/server", () => ({
  getServerSupabase: async () => ({
    auth: {
      getClaims: async () => ({ data: state.signedIn ? { claims: { sub: "u1" } } : null }),
      getUser: async () => ({ data: { user: { id: "u1", user_metadata: state.metadata } } }),
      updateUser: async ({ data }: { data: Record<string, unknown> }) => {
        if (state.saveFails) return { error: { message: "down" } };
        state.metadata = { ...state.metadata, ...data };
        return { error: null };
      },
    },
    from: () => ({ select: async () => ({ count: state.pages }) }),
  }),
}));

import { GET } from "@/app/auth/continue/route";

const visit = async (query = "") => (await GET(new NextRequest(`http://localhost/auth/continue${query}`))).headers.get("location");

describe("where a login lands", () => {
  beforeEach(() => Object.assign(state, { signedIn: true, pages: 0, metadata: { full_name: "Test" }, saveFails: false }));

  it("shows onboarding on the first login only", async () => {
    expect(await visit()).toMatch(/\/onboarding$/);
    expect(await visit()).toMatch(/\/dashboard$/);
    expect(state.metadata).toEqual({ full_name: "Test", onboarding_seen: true });
  });
  it("skips onboarding when a Page is already connected", async () => {
    state.pages = 1;
    expect(await visit()).toMatch(/\/dashboard$/);
  });
  it("follows an explicit next without using up the first visit", async () => {
    expect(await visit("?next=%2Fcalendar")).toMatch(/\/calendar$/);
    expect(await visit()).toMatch(/\/onboarding$/);
  });
  it("still lets people in when saving fails", async () => {
    state.saveFails = true;
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect(await visit()).toMatch(/\/onboarding$/);
  });
  it("sends signed-out visitors to login", async () => {
    state.signedIn = false;
    expect(await visit()).toMatch(/\/login$/);
  });
});
