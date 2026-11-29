// Tiny stand-in for graph.facebook.com + the Facebook Login dialog, used by
// the Playwright tests. Records every publish so tests can assert on it.
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_GRAPH_PORT ?? 4010);
const published = [];

const PAGES = [{ id: "5550001", name: "Dhaka Fashion House", access_token: "PAGE_TOKEN_1", tasks: ["CREATE_CONTENT", "MANAGE"] }];

async function readBody(req) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  return Object.fromEntries(new URLSearchParams(raw));
}

const json = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const path = url.pathname.replace(/^\/v\d+\.\d+/, "");

  if (path === "/__published") return json(res, 200, published);
  if (path === "/__reset") return (published.length = 0), json(res, 200, { ok: true });
  if (path === "/dialog/oauth") {
    const back = new URL(url.searchParams.get("redirect_uri"));
    back.searchParams.set("code", "MOCK_CODE");
    back.searchParams.set("state", url.searchParams.get("state") ?? "");
    res.writeHead(302, { location: back.toString() });
    return res.end();
  }
  if (path === "/oauth/access_token") {
    const long = url.searchParams.get("grant_type") === "fb_exchange_token";
    return json(res, 200, { access_token: long ? "LONG_USER_TOKEN" : "SHORT_USER_TOKEN", token_type: "bearer", expires_in: long ? 5184000 : 3600 });
  }
  if (path === "/me") return json(res, 200, { id: "10001", name: "E2E Seller" });
  if (path === "/me/accounts") return json(res, 200, { data: PAGES });

  const feed = path.match(/^\/(\d+)\/(feed|photos)$/);
  if (feed && req.method === "POST") {
    const body = await readBody(req);
    if (body.access_token !== "PAGE_TOKEN_1") return json(res, 400, { error: { message: "Invalid OAuth access token", code: 190 } });
    const id = `${feed[1]}_${Date.now()}`;
    published.push({ kind: feed[2], pageId: feed[1], message: body.message ?? body.caption, url: body.url, id });
    return json(res, 200, feed[2] === "photos" ? { id: `photo_${Date.now()}`, post_id: id } : { id });
  }
  const comment = path.match(/^\/([\d_]+)\/comments$/);
  if (comment && req.method === "POST") {
    const body = await readBody(req);
    published.push({ kind: "comment", objectId: comment[1], message: body.message });
    return json(res, 200, { id: `c_${Date.now()}` });
  }
  const page = path.match(/^\/(\d+)$/);
  if (page) return json(res, 200, { id: page[1], name: "Dhaka Fashion House" });

  json(res, 404, { error: { message: `mock: no route for ${req.method} ${path}`, code: 100 } });
}).listen(PORT, "127.0.0.1", () => console.log(`mock graph on :${PORT}`));
