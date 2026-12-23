import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StudioEvent } from "@/lib/studio";

const recordAiUsage = vi.fn(async () => {});
vi.mock("@/lib/ai", () => ({
  STUDIO_MODEL: "gemini-test",
  emptyUsage: () => ({ input: 0, output: 0, thinking: 0, total: 0 }),
  geminiApiKey: () => "key",
  getTokenBudget: async () => ({ available: true, used: 0, limit: 100_000, remaining: 100_000 }),
  recordAiUsage,
}));
vi.mock("@/lib/data/pages", () => ({ listPages: async () => [] }));
vi.mock("@/lib/data/session", () => ({ requireWorkspace: async () => ({ id: "w1", name: "Shop", role: "owner" }) }));
vi.mock("@/lib/supabase/server", () => ({ getServerSupabase: async () => ({ auth: { getClaims: async () => ({ data: { claims: { sub: "u1" } } }) } }) }));

const { POST } = await import("@/app/api/studio/chat/route");

type Part = { text?: string; functionCall?: object; functionResponse?: object };
const chunk = (part: Part, extra: object = {}) => ({ candidates: [{ content: { role: "model", parts: [part] }, ...extra }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 5, totalTokenCount: 10 } });
const sse = (chunks: object[]) => new Response(chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
const ask = (history: unknown[] = []) => POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ text: "৬০টি পোস্ট", history }) }));
const events = async (res: Response) => (await res.text()).trim().split("\n").map((l) => JSON.parse(l) as StudioEvent);

describe("studio chat", () => {
  const gemini = vi.fn();
  beforeEach(() => {
    recordAiUsage.mockClear();
    gemini.mockReset();
    vi.stubGlobal("fetch", gemini);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("never ends the history on an unanswered function call", async () => {
    // A model that calls the function whenever it is allowed to.
    gemini.mockImplementation(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      return body.toolConfig?.functionCallingConfig?.mode === "NONE"
        ? sse([chunk({ text: "হয়ে গেছে" }, { finishReason: "STOP" })])
        : sse([chunk({ functionCall: { name: "add_post_drafts", args: { posts: [{ caption: "অফার" }] } } }, { finishReason: "STOP" })]);
    });
    const out = await events(await ask());
    expect(out.filter((e) => e.type === "drafts")).toHaveLength(4);
    const done = out.find((e) => e.type === "done") as { history: Array<{ role: string; parts: Part[] }> };
    expect(done.history.at(-1)).toMatchObject({ role: "model", parts: [{ text: "হয়ে গেছে" }] });
    expect(recordAiUsage).toHaveBeenCalledWith(expect.objectContaining({ usage: expect.objectContaining({ total: 50 }) }));
  });

  it("accepts a history of more than 80 streamed chunks", async () => {
    gemini.mockImplementation(async () => sse([chunk({ text: "ঠিক আছে" }, { finishReason: "STOP" })]));
    const history = [{ role: "user", parts: [{ text: "হাই" }] }, ...Array.from({ length: 120 }, () => ({ role: "model", parts: [{ text: "ক" }] }))];
    const res = await ask(history);
    expect(res.status).toBe(200);
    expect((await events(res)).some((e) => e.type === "done")).toBe(true);
  });

  it("meters a reply the user stopped", async () => {
    gemini.mockImplementation(
      async () =>
        new Response(
          new ReadableStream({
            start(c) {
              c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(chunk({ text: "শুরু" }))}\n\n`));
              setTimeout(() => c.error(new DOMException("aborted", "AbortError")), 50);
            },
          }),
          { headers: { "content-type": "text/event-stream" } },
        ),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reader = (await ask()).body!.getReader();
    await reader.read();
    await reader.cancel();
    await vi.waitFor(() => expect(recordAiUsage).toHaveBeenCalledWith(expect.objectContaining({ usage: expect.objectContaining({ total: 10 }) })));
  });
});
