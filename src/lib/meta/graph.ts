/**
 * Minimal Meta Graph API client (official API only). The base URL and
 * version come from env so tests can point it at a mock server.
 */
export type GraphConfig = {
  baseUrl: string; // e.g. https://graph.facebook.com
  version: string; // e.g. v23.0
  appId: string;
  appSecret: string;
  fetchImpl?: typeof fetch;
};

/** "unknown_outcome": a write was sent but no answer came back, so Facebook may or may not have done it. */
export type GraphErrorKind = "token_expired" | "permission" | "rate_limited" | "transient" | "invalid_request" | "unknown_outcome";

export class GraphError extends Error {
  constructor(
    message: string,
    readonly kind: GraphErrorKind,
    readonly code: number | null = null,
    readonly subcode: number | null = null,
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = "GraphError";
  }
  get retryable(): boolean {
    return this.kind === "transient" || this.kind === "rate_limited";
  }
}

/** Classifies a Graph error body per https://developers.facebook.com/docs/graph-api/guides/error-handling */
export function classifyGraphError(status: number, body: unknown): GraphError {
  const err = (body as { error?: { message?: string; code?: number; error_subcode?: number; type?: string; is_transient?: boolean } })?.error;
  const code = typeof err?.code === "number" ? err.code : null;
  const subcode = typeof err?.error_subcode === "number" ? err.error_subcode : null;
  const message = err?.message ?? `Graph API HTTP ${status}`;

  let kind: GraphErrorKind;
  if (code === 190 || code === 102 || [458, 459, 460, 463, 464, 467, 492].includes(subcode ?? -1)) kind = "token_expired";
  else if (code === 10 || (code !== null && code >= 200 && code < 300)) kind = "permission";
  else if ([4, 17, 32, 341, 613].includes(code ?? -1)) kind = "rate_limited";
  else if (err?.is_transient || code === 1 || code === 2 || status >= 500 || status === 0) kind = "transient";
  else kind = "invalid_request";

  return new GraphError(message, kind, code, subcode, status);
}

/** Connection failures that happen before anything is sent, so repeating the call is safe. */
const NEVER_SENT = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ENETUNREACH", "EHOSTUNREACH", "UND_ERR_CONNECT_TIMEOUT"]);

function networkError(method: string, e: unknown): GraphError {
  const code = (e as { cause?: { code?: string } } | null)?.cause?.code;
  const safeToRepeat = method === "GET" || (code !== undefined && NEVER_SENT.has(code));
  return new GraphError(e instanceof Error ? e.message : "Network error", safeToRepeat ? "transient" : "unknown_outcome", null, null, 0);
}

export function createGraphClient(config: GraphConfig) {
  const fetchImpl = config.fetchImpl ?? fetch;
  const root = `${config.baseUrl.replace(/\/$/, "")}/${config.version}`;

  async function call<T>(method: "GET" | "POST" | "DELETE", path: string, params: Record<string, string | undefined>): Promise<T> {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined)) as Record<string, string>;
    const url = new URL(`${root}${path}`);
    let body: URLSearchParams | undefined;
    if (method === "GET") {
      for (const [k, v] of Object.entries(clean)) url.searchParams.set(k, v);
    } else {
      body = new URLSearchParams(clean);
    }
    let res: Response;
    try {
      res = await fetchImpl(url, {
        method,
        body,
        headers: body ? { "content-type": "application/x-www-form-urlencoded" } : undefined,
        cache: "no-store",
        // Facebook downloads the image during a photo post, which can be slow.
        signal: AbortSignal.timeout(method === "GET" ? 20_000 : 30_000),
      });
    } catch (e) {
      throw networkError(method, e);
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok || (json as { error?: unknown }).error) throw classifyGraphError(res.status, json);
    return json as T;
  }

  return {
    /** Short-lived user token from the OAuth `code`. */
    exchangeCode(code: string, redirectUri: string) {
      return call<{ access_token: string; expires_in?: number }>("GET", "/oauth/access_token", {
        client_id: config.appId,
        client_secret: config.appSecret,
        redirect_uri: redirectUri,
        code,
      });
    },
    /** Long-lived (~60 day) user token. Page tokens derived from it don't expire. */
    exchangeLongLived(shortToken: string) {
      return call<{ access_token: string; expires_in?: number }>("GET", "/oauth/access_token", {
        grant_type: "fb_exchange_token",
        client_id: config.appId,
        client_secret: config.appSecret,
        fb_exchange_token: shortToken,
      });
    },
    me(userToken: string) {
      return call<{ id: string; name?: string }>("GET", "/me", { access_token: userToken, fields: "id,name" });
    },
    async listPages(userToken: string) {
      type RawPage = { id: string; name: string; access_token?: string; tasks?: string[]; picture?: { data?: { url?: string } } };
      const fields = "id,name,access_token,tasks,picture{url}";
      const res = await call<{ data: RawPage[] }>("GET", "/me/accounts", { access_token: userToken, fields, limit: "100" });
      const seen = new Map(res.data.map((p) => [p.id, p]));

      // Pages managed through a Meta Business portfolio are missing from
      // /me/accounts; they are reachable through the user's businesses
      // (needs business_management). Always look there too: someone can manage
      // both kinds.
      const biz = await call<{ data: Array<{ id: string; owned_pages?: { data: RawPage[] }; client_pages?: { data: RawPage[] } }> }>(
        "GET",
        "/me/businesses",
        { access_token: userToken, fields: `owned_pages.limit(100){${fields}},client_pages.limit(100){${fields}}`, limit: "50" },
      ).catch(() => ({ data: [] }));
      for (const b of biz.data ?? []) {
        for (const p of [...(b.owned_pages?.data ?? []), ...(b.client_pages?.data ?? [])]) {
          if (!seen.get(p.id)?.access_token) seen.set(p.id, p);
        }
      }

      return [...seen.values()]
        .filter((p) => Boolean(p.access_token))
        .map((p) => ({
          id: p.id,
          name: p.name,
          accessToken: p.access_token as string,
          canPublish: !p.tasks || p.tasks.includes("CREATE_CONTENT") || p.tasks.includes("MANAGE"),
          pictureUrl: p.picture?.data?.url ?? null,
        }));
    },
    /** Which permissions the user actually granted (for diagnostics). */
    grantedPermissions(userToken: string) {
      return call<{ data: Array<{ permission: string; status: string }> }>("GET", "/me/permissions", { access_token: userToken });
    },
    /** Checks a Page token still works (used for "token health"). */
    checkPageToken(pageId: string, pageToken: string) {
      return call<{ id: string; name: string }>("GET", `/${pageId}`, { access_token: pageToken, fields: "id,name" });
    },
    publishText(pageId: string, pageToken: string, message: string) {
      return call<{ id: string }>("POST", `/${pageId}/feed`, { access_token: pageToken, message });
    },
    publishPhoto(pageId: string, pageToken: string, imageUrl: string, caption: string) {
      return call<{ id: string; post_id?: string }>("POST", `/${pageId}/photos`, {
        access_token: pageToken,
        url: imageUrl,
        caption,
        published: "true",
      });
    },
    comment(objectId: string, pageToken: string, message: string) {
      return call<{ id: string }>("POST", `/${objectId}/comments`, { access_token: pageToken, message });
    },
    revokePermissions(userToken: string) {
      return call<{ success: boolean }>("DELETE", "/me/permissions", { access_token: userToken });
    },
  };
}

export type GraphClient = ReturnType<typeof createGraphClient>;

export const META_SCOPES = ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "business_management"] as const;

export function buildOAuthDialogUrl(opts: { dialogBaseUrl: string; version: string; appId: string; redirectUri: string; state: string }): string {
  const url = new URL(`${opts.dialogBaseUrl.replace(/\/$/, "")}/${opts.version}/dialog/oauth`);
  url.searchParams.set("client_id", opts.appId);
  url.searchParams.set("redirect_uri", opts.redirectUri);
  url.searchParams.set("state", opts.state);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", META_SCOPES.join(","));
  return url.toString();
}
