import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = { signedIn: false, cookieName: undefined as string | undefined };
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: { cookieOptions?: { name: string } }) => {
    state.cookieName = options.cookieOptions?.name;
    return { auth: { getClaims: async () => ({ data: state.signedIn ? { claims: { sub: "u1" } } : null }) } };
  },
}));

const LOGIN = "https://rupantorsoft.com/auth/login";

/** Loads the proxy as a deployment with these variables would be built. */
async function visit(path: string, env: Record<string, string> = {}, cookie = "") {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://rupantorsoft.com/postpilot");
  vi.stubEnv("NEXT_PUBLIC_LOGIN_URL", "");
  vi.stubEnv("NEXT_PUBLIC_SHARED_SESSION", "");
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  const { proxy } = await import("@/proxy");
  const request = new NextRequest(`https://postpilot.example/postpilot${path}`, { headers: { cookie }, nextConfig: { basePath: "/postpilot" } });
  return proxy(request);
}
const goesTo = async (...args: Parameters<typeof visit>) => (await visit(...args)).headers.get("location");
const loginFor = (next: string) => `${LOGIN}?next=${encodeURIComponent(next)}`;

describe("the shared login", () => {
  beforeEach(() => Object.assign(state, { signedIn: false, cookieName: undefined }));

  it("sends signed-out visitors to /auth/login and back to where they were", async () => {
    expect(await goesTo("/calendar?view=list")).toBe(loginFor("/postpilot/calendar?view=list"));
    expect(state.cookieName).toBe("rs-session");
  });
  it("lets /auth/continue pick the first screen when nothing was asked for", async () => {
    expect(await goesTo("/login")).toBe(loginFor("/postpilot/auth/continue"));
    expect(await goesTo("/login?next=/pages")).toBe(loginFor("/postpilot/pages"));
    expect(await goesTo("/login?next=https://evil.example")).toBe(loginFor("/postpilot/auth/continue"));
  });
  it("answers API calls with 401 instead of a login page", async () => {
    expect((await visit("/api/studio/chat")).status).toBe(401);
  });
  it("leaves the password to the shared pages", async () => {
    expect(await goesTo("/auth/reset")).toBe("https://rupantorsoft.com/auth/forgot");
  });
  it("removes Post Pilot's own old session, and only that", async () => {
    state.signedIn = true;
    const response = await visit("/dashboard", {}, "sb-abc-auth-token.0=x; sb-abc-auth-token.1=y; sb-bazaros-auth=z; pp_ws=w");
    expect(response.cookies.getAll().map((c) => c.name)).toEqual(["sb-abc-auth-token.0", "sb-abc-auth-token.1"]);
    expect(response.headers.get("set-cookie")).toContain("Expires=Thu, 01 Jan 1970");
  });
  it("can be switched off, back to Post Pilot's own login", async () => {
    expect(await goesTo("/calendar", { NEXT_PUBLIC_SHARED_SESSION: "off" })).toBe("https://rupantorsoft.com/saas/postpilot/login/?next=%2Fcalendar");
    expect(state.cookieName).toBeUndefined();
  });
  it("goes back to the in-app login page when that is the one set", async () => {
    const own = { NEXT_PUBLIC_SHARED_SESSION: "off", NEXT_PUBLIC_LOGIN_URL: "/login" };
    expect(await goesTo("/calendar", own)).toBe("https://postpilot.example/postpilot/login?next=%2Fcalendar");
  });
  it("is used in production whatever the old login page is set to", async () => {
    expect(await goesTo("/calendar", { NEXT_PUBLIC_LOGIN_URL: "/login" })).toBe(loginFor("/postpilot/calendar"));
    expect(state.cookieName).toBe("rs-session");
  });
  it("is off on localhost, unless it is switched on", async () => {
    const local = { NEXT_PUBLIC_APP_URL: "http://localhost:3000/postpilot", NEXT_PUBLIC_LOGIN_URL: "/login" };
    expect(await goesTo("/calendar", local)).toBe("https://postpilot.example/postpilot/login?next=%2Fcalendar");
    expect(await goesTo("/calendar", { ...local, NEXT_PUBLIC_SHARED_SESSION: "on" })).toBe(
      `http://localhost:3000/auth/login?next=${encodeURIComponent("/postpilot/calendar")}`,
    );
  });
});
