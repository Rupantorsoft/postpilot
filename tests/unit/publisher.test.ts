import { describe, expect, it, vi } from "vitest";
import { GraphError, classifyGraphError, createGraphClient } from "@/lib/meta/graph";
import { MAX_ATTEMPTS, RUN_BUDGET_MS, retryDelayMs, runPublisher, type ClaimedPost, type PublisherDeps } from "@/lib/publisher/core";

const NOW = new Date("2026-12-01T08:00:00Z");

function post(overrides: Partial<ClaimedPost> = {}): ClaimedPost {
  return { id: "p1", workspace_id: "w1", social_account_id: "a1", caption: "আজকের অফার", first_comment: null, media: [], attempts: 1, status: "publishing", ...overrides };
}

function makeDeps(posts: ClaimedPost[], overrides: Partial<PublisherDeps> = {}) {
  const calls = { published: [] as unknown[], retry: [] as unknown[], failed: [] as unknown[], expired: [] as string[], audits: [] as unknown[] };
  const deps: PublisherDeps = {
    claim: vi.fn(async (n: number) => posts.splice(0, n)),
    releaseStuck: vi.fn(async () => 0),
    getAccount: vi.fn(async (id: string) => ({ id, page_id: "page-1", encrypted_page_token: "enc", token_status: "active" as const })),
    decrypt: vi.fn(() => "PAGE_TOKEN"),
    signMediaUrl: vi.fn(async (p: string) => `https://signed.example/${p}`),
    graph: {
      publishText: vi.fn(async () => ({ id: "page-1_111" })),
      publishPhoto: vi.fn(async () => ({ id: "photo-9", post_id: "page-1_222" })),
      comment: vi.fn(async () => ({ id: "c-1" })),
    },
    markPublished: vi.fn(async (id, d) => void calls.published.push({ id, ...d })),
    markRetry: vi.fn(async (id, d) => void calls.retry.push({ id, ...d })),
    markFailed: vi.fn(async (id, d) => void calls.failed.push({ id, ...d })),
    markTokenExpired: vi.fn(async (id) => void calls.expired.push(id)),
    audit: vi.fn(async (e) => void calls.audits.push(e)),
    now: () => NOW,
    ...overrides,
  };
  return { deps, calls };
}

describe("retryDelayMs", () => {
  it("backs off exponentially", () => {
    expect(retryDelayMs(1)).toBe(60_000);
    expect(retryDelayMs(2)).toBe(240_000);
    expect(retryDelayMs(3)).toBe(960_000);
  });
});

describe("runPublisher", () => {
  it("publishes a text post and stores fb_post_id", async () => {
    const { deps, calls } = makeDeps([post()]);
    const res = await runPublisher(deps);
    expect(deps.graph.publishText).toHaveBeenCalledWith("page-1", "PAGE_TOKEN", "আজকের অফার");
    expect(calls.published).toEqual([{ id: "p1", fbPostId: "page-1_111", fbCommentId: null, publishedAt: NOW, note: null }]);
    expect(res).toMatchObject({ claimed: 1, outcomes: [{ id: "p1", result: "published" }] });
  });

  it("publishes a photo via a signed URL and comments on the post id", async () => {
    const { deps, calls } = makeDeps([post({ media: [{ path: "w1/x.jpg", type: "image" }], first_comment: "  অর্ডার লিংক  " })]);
    await runPublisher(deps);
    expect(deps.graph.publishPhoto).toHaveBeenCalledWith("page-1", "PAGE_TOKEN", "https://signed.example/w1/x.jpg", "আজকের অফার");
    expect(deps.graph.comment).toHaveBeenCalledWith("page-1_222", "PAGE_TOKEN", "অর্ডার লিংক");
    expect(calls.published[0]).toMatchObject({ fbPostId: "page-1_222", fbCommentId: "c-1" });
  });

  it("does not re-publish when only the first comment fails", async () => {
    const { deps, calls } = makeDeps([post({ first_comment: "hi" })]);
    deps.graph.comment = vi.fn(async () => {
      throw new GraphError("boom", "transient");
    });
    await runPublisher(deps);
    expect(calls.retry).toHaveLength(0);
    expect(calls.published[0]).toMatchObject({ fbCommentId: null });
    expect((calls.published[0] as { note: string }).note).toContain("প্রথম কমেন্ট");
  });

  it("schedules a retry with backoff on transient errors", async () => {
    const { deps, calls } = makeDeps([post({ attempts: 1 })]);
    deps.graph.publishText = vi.fn(async () => {
      throw new GraphError("Service temporarily unavailable", "transient", 2);
    });
    const res = await runPublisher(deps);
    expect(res.outcomes[0].result).toBe("retry");
    expect(calls.retry[0]).toMatchObject({ id: "p1", nextAttemptAt: new Date(NOW.getTime() + 60_000) });
    expect(calls.failed).toHaveLength(0);
  });

  it(`marks failed after ${MAX_ATTEMPTS} attempts`, async () => {
    const { deps, calls } = makeDeps([post({ attempts: MAX_ATTEMPTS })]);
    deps.graph.publishText = vi.fn(async () => {
      throw new GraphError("x", "rate_limited", 4);
    });
    await runPublisher(deps);
    expect(calls.retry).toHaveLength(0);
    expect(calls.failed[0]).toMatchObject({ id: "p1" });
    expect(calls.audits).toContainEqual(expect.objectContaining({ action: "post.publish_failed" }));
  });

  it("flags expired tokens and fails without retrying", async () => {
    const { deps, calls } = makeDeps([post()]);
    deps.graph.publishText = vi.fn(async () => {
      throw classifyGraphError(400, { error: { message: "Error validating access token", code: 190, error_subcode: 463 } });
    });
    await runPublisher(deps);
    expect(calls.expired).toEqual(["a1"]);
    expect(calls.retry).toHaveLength(0);
    expect((calls.failed[0] as { lastError: string }).lastError).toContain("আবার কানেক্ট");
  });

  it("does not call Graph for pages already flagged expired", async () => {
    const { deps, calls } = makeDeps([post()], {
      getAccount: vi.fn(async () => ({ id: "a1", page_id: "p", encrypted_page_token: "e", token_status: "expired" as const })),
    });
    await runPublisher(deps);
    expect(deps.graph.publishText).not.toHaveBeenCalled();
    expect(calls.failed).toHaveLength(1);
  });

  it("fails posts whose page was disconnected", async () => {
    const { deps, calls } = makeDeps([post()], { getAccount: vi.fn(async () => null) });
    await runPublisher(deps);
    expect(calls.failed).toHaveLength(1);
  });

  it("fails immediately on non-retryable request errors with a readable message", async () => {
    const { deps, calls } = makeDeps([post()]);
    deps.graph.publishText = vi.fn(async () => {
      throw classifyGraphError(400, { error: { message: "(#100) Invalid parameter", code: 100 } });
    });
    await runPublisher(deps);
    expect((calls.failed[0] as { lastError: string }).lastError).toBe("Facebook পোস্টটি গ্রহণ করেনি: (#100) Invalid parameter");
  });

  it("never retries when Facebook may already have the post", async () => {
    const { deps, calls } = makeDeps([post()]);
    deps.graph.publishText = vi.fn(async () => {
      throw new GraphError("The operation was aborted due to timeout", "unknown_outcome", null, null, 0);
    });
    await runPublisher(deps);
    expect(calls.retry).toHaveLength(0);
    expect((calls.failed[0] as { lastError: string }).lastError).toContain("পেজটি দেখে নিন");
  });

  it("retries when the image can't be read from storage", async () => {
    const { deps, calls } = makeDeps([post({ media: [{ path: "w1/x.jpg", type: "image" }] })], {
      signMediaUrl: vi.fn(async () => {
        throw new Error("storage unavailable");
      }),
    });
    await runPublisher(deps);
    expect(deps.graph.publishPhoto).not.toHaveBeenCalled();
    expect(calls.retry).toHaveLength(1);
  });

  it("claims one post at a time and leaves the rest unclaimed when time runs out", async () => {
    const queue = ["a", "b", "c"].map((id) => post({ id }));
    let t = NOW.getTime();
    const { deps } = makeDeps(queue, { now: () => new Date(t) });
    deps.graph.publishText = vi.fn(async () => {
      t += RUN_BUDGET_MS / 2;
      return { id: "x" };
    });
    const res = await runPublisher(deps);
    expect(res.outcomes.map((o) => o.id)).toEqual(["a", "b"]);
    expect(queue.map((p) => p.id)).toEqual(["c"]);
  });

  it("releases stuck posts before claiming", async () => {
    const order: string[] = [];
    const { deps } = makeDeps([], {
      releaseStuck: vi.fn(async () => (order.push("release"), 2)),
      claim: vi.fn(async () => (order.push("claim"), [])),
    });
    const res = await runPublisher(deps);
    expect(order).toEqual(["release", "claim"]);
    expect(res.released).toBe(2);
  });
});

describe("classifyGraphError", () => {
  it.each([
    [400, { error: { code: 190 } }, "token_expired"],
    [400, { error: { code: 200 } }, "permission"],
    [400, { error: { code: 10 } }, "permission"],
    [400, { error: { code: 4 } }, "rate_limited"],
    [500, { error: { code: 1 } }, "transient"],
    [503, {}, "transient"],
    [400, { error: { code: 100 } }, "invalid_request"],
  ])("%i %j → %s", (status, body, kind) => {
    expect(classifyGraphError(status, body).kind).toBe(kind);
  });
});

describe("createGraphClient", () => {
  const client = (fetchImpl: typeof fetch) => createGraphClient({ baseUrl: "https://graph.test", version: "v23.0", appId: "1", appSecret: "s", fetchImpl });
  const failing = (error: Error) => client(vi.fn(async () => Promise.reject(error)) as unknown as typeof fetch);

  it("treats a write that got no answer as unknown, and a read as retryable", async () => {
    const timeout = new DOMException("timed out", "TimeoutError");
    await expect(failing(timeout).publishText("p", "t", "hi")).rejects.toMatchObject({ kind: "unknown_outcome", retryable: false });
    await expect(failing(timeout).me("t")).rejects.toMatchObject({ kind: "transient" });
  });

  it("retries a write that never left", async () => {
    const refused = new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } });
    await expect(failing(refused).publishText("p", "t", "hi")).rejects.toMatchObject({ kind: "transient" });
  });

  it("lists personal and business Pages together, once each", async () => {
    const page = (id: string) => ({ id, name: id, access_token: `t-${id}` });
    const graph = client(
      vi.fn(async (url: URL) => {
        const body = url.pathname.endsWith("/me/accounts") ? { data: [page("a")] } : { data: [{ id: "biz", owned_pages: { data: [page("a"), page("b")] } }] };
        return Response.json(body);
      }) as unknown as typeof fetch,
    );
    expect((await graph.listPages("t")).map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("still lists personal Pages when the business lookup fails", async () => {
    const graph = client(
      vi.fn(async (url: URL) =>
        url.pathname.endsWith("/me/accounts") ? Response.json({ data: [{ id: "a", name: "a", access_token: "t" }] }) : Response.json({ error: { code: 200 } }, { status: 403 }),
      ) as unknown as typeof fetch,
    );
    expect((await graph.listPages("t")).map((p) => p.id)).toEqual(["a"]);
  });
});
