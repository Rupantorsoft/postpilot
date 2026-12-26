// Prints `KEY=value` lines for a local Supabase (from `supabase status -o json`)
// plus the fixed e2e settings. Usage: node e2e/supabase-env.mjs >> "$GITHUB_ENV"
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const s = JSON.parse(execSync("supabase status -o json", { encoding: "utf8" }));
const pick = (...keys) => keys.map((k) => s[k]).find(Boolean);

const env = {
  NEXT_PUBLIC_SUPABASE_URL: pick("API_URL", "api_url"),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: pick("PUBLISHABLE_KEY", "ANON_KEY", "anon_key"),
  SUPABASE_SECRET_KEY: pick("SECRET_KEY", "SERVICE_ROLE_KEY", "service_role_key"),
  META_APP_ID: "1234567890",
  META_APP_SECRET: "e2e-app-secret",
  META_GRAPH_VERSION: "v23.0",
  META_GRAPH_BASE_URL: "http://127.0.0.1:4010",
  META_OAUTH_DIALOG_BASE_URL: "http://127.0.0.1:4010",
  TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  CRON_SECRET: randomBytes(24).toString("hex"),
  NEXT_PUBLIC_APP_URL: "http://localhost:3100/postpilot",
  NEXT_PUBLIC_LOGIN_URL: "/login",
  RUPANTORPAY_API_KEY: "e2e-rupantorpay-key",
  RUPANTORPAY_BASE_URL: "http://127.0.0.1:4010/rupantorpay",
};
for (const [k, v] of Object.entries(env)) {
  if (!v) throw new Error(`Missing ${k} from supabase status`);
  console.log(`${k}=${v}`);
}
