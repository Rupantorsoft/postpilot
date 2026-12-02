import { beforeAll, describe, expect, it } from "vitest";
import { as, createTestDb, createUser, type TestDb } from "./harness";

let db: TestDb;
let alice: { id: string; workspaceId: string };

beforeAll(async () => {
  db = await createTestDb();
  alice = await createUser(db, "alice@example.com", "Alice");
});

describe("workspace deletion", () => {
  it("audit log accepts workspace.create and workspace.delete", async () => {
    for (const action of ["workspace.create", "workspace.delete"]) {
      await db.query(`insert into public.audit_log (workspace_id, actor_id, action) values (null, $1, $2)`, [alice.id, action]);
    }
    await expect(db.query(`insert into public.audit_log (action) values ('workspace.rename')`)).rejects.toThrow();
  });

  it("users cannot delete a workspace directly, even their own", async () => {
    await as(db, "authenticated", alice.id, () => db.query(`delete from public.workspaces where id = $1`, [alice.workspaceId])).catch(() => {});
    const left = await db.query(`select 1 from public.workspaces where id = $1`, [alice.workspaceId]);
    expect(left.rows).toHaveLength(1);
  });

  it("deleting a workspace removes its members, posts and usage rows", async () => {
    const { rows } = await db.query<{ id: string }>(`insert into public.workspaces (name, owner_id) values ('Temp', $1) returning id`, [alice.id]);
    const ws = rows[0].id;
    await db.query(`insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, 'owner')`, [ws, alice.id]);
    await db.query(`insert into public.ai_usage_events (workspace_id, user_id, provider, model, total_tokens) values ($1, $2, 'gemini', 'm', 10)`, [ws, alice.id]);
    await db.query(`delete from public.workspaces where id = $1`, [ws]);
    for (const t of ["workspace_members", "ai_usage_events", "posts", "social_accounts"]) {
      const r = await db.query(`select 1 from public.${t} where workspace_id = $1`, [ws]);
      expect(r.rows, t).toHaveLength(0);
    }
  });
});

describe("avatars bucket", () => {
  it("is public and only takes small images", async () => {
    const { rows } = await db.query<{ public: boolean; file_size_limit: number; allowed_mime_types: string[] }>(
      `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars'`,
    );
    expect(rows[0]).toMatchObject({ public: true, file_size_limit: 1048576 });
    expect(rows[0].allowed_mime_types).toEqual(["image/webp", "image/png", "image/jpeg"]);
  });
});

describe("publisher trigger key", () => {
  it("exists, is long and random, and only the service role can read it", async () => {
    const { rows } = await db.query<{ secret: string }>(`select secret from public.cron_keys where name = 'publisher'`);
    expect(rows[0].secret).toMatch(/^[0-9a-f]{64}$/);
    await expect(as(db, "authenticated", alice.id, () => db.query(`select secret from public.cron_keys`))).rejects.toThrow();
    await expect(as(db, "anon", null, () => db.query(`select secret from public.cron_keys`))).rejects.toThrow();
    const svc = await as(db, "service_role", null, () => db.query(`select secret from public.cron_keys`));
    expect(svc.rows).toHaveLength(1);
  });
});
