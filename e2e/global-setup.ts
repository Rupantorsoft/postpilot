/** Creates (or recreates) the e2e user through the Supabase admin API. */
export const E2E_USER = { email: "e2e-seller@example.com", password: "E2e-Passw0rd!", fullName: "E2E Seller" };

export default async function globalSetup() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("e2e needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (run against a local Supabase)");
  if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("Refusing to run e2e against a non-local Supabase");

  const headers = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" };
  const list = await fetch(`${url}/auth/v1/admin/users?per_page=200`, { headers }).then((r) => r.json());
  for (const u of list.users ?? []) {
    if (u.email === E2E_USER.email) await fetch(`${url}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers });
  }
  const res = await fetch(`${url}/auth/v1/admin/users`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email: E2E_USER.email, password: E2E_USER.password, email_confirm: true, user_metadata: { full_name: E2E_USER.fullName } }),
  });
  if (!res.ok) throw new Error(`Could not create e2e user: ${res.status} ${await res.text()}`);
}
