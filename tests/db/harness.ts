import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const root = join(__dirname, "..", "..");

/** Fresh in-memory Postgres with the Supabase shim + all our migrations applied. */
export async function createTestDb() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(readFileSync(join(__dirname, "supabase-shim.sql"), "utf8"));
  const dir = join(root, "supabase", "migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(dir, file), "utf8"));
  }
  return db;
}

export type TestDb = Awaited<ReturnType<typeof createTestDb>>;

/** Runs `fn` as an API role (like PostgREST does), then resets. */
export async function as<T>(db: TestDb, role: "authenticated" | "anon" | "service_role", userId: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${role}`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? ""]);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
  }
}

export async function createUser(db: TestDb, email: string, fullName?: string) {
  const res = await db.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [
    email,
    fullName ? { full_name: fullName } : {},
  ]);
  const id = res.rows[0].id;
  const ws = await db.query<{ id: string }>(`select id from public.workspaces where owner_id = $1`, [id]);
  return { id, workspaceId: ws.rows[0]?.id };
}

export async function addPage(db: TestDb, workspaceId: string, pageId = "111") {
  const res = await db.query<{ id: string }>(
    `insert into public.social_accounts (workspace_id, fb_user_id, page_id, page_name, encrypted_page_token)
     values ($1, '999', $2, 'Test Page', 'v1.secret') returning id`,
    [workspaceId, pageId],
  );
  return res.rows[0].id;
}
