import { beforeAll, describe, expect, it } from "vitest";
import { addPage, as, createTestDb, createUser, type TestDb } from "./harness";

let db: TestDb;
let alice: { id: string; workspaceId: string };
let bob: { id: string; workspaceId: string };

beforeAll(async () => {
  db = await createTestDb();
  alice = await createUser(db, "alice@example.com", "Alice");
  bob = await createUser(db, "bob@example.com", "Bob");
  await addPage(db, alice.workspaceId, "1");
  await db.query(`update public.social_accounts set token_status = 'expired' where id = $1`, [await addPage(db, bob.workspaceId, "2")]);
  const use = (u: typeof alice, tokens: number, at: string) =>
    db.query(`insert into public.ai_usage_events (workspace_id, user_id, provider, model, total_tokens, created_at) values ($1, $2, 'gemini', 'm', $3, $4)`, [u.workspaceId, u.id, tokens, at]);
  await use(alice, 100, "2026-12-05T00:00:00Z");
  await use(alice, 50, "2026-12-06T00:00:00Z");
  await use(alice, 999, "2026-11-05T00:00:00Z");
  await use(bob, 7, "2026-12-05T00:00:00Z");
});

describe("platform_admins", () => {
  it("users cannot read the list or add themselves, even once they are admins", async () => {
    await db.query(`insert into public.platform_admins (user_id) values ($1)`, [bob.id]);
    for (const u of [alice, bob]) {
      await expect(as(db, "authenticated", u.id, () => db.query(`select * from public.platform_admins`))).rejects.toThrow(/permission denied/);
      await expect(as(db, "authenticated", u.id, () => db.query(`insert into public.platform_admins (user_id) values ($1)`, [alice.id]))).rejects.toThrow(/permission denied/);
    }
  });

  it("the server can read it", async () => {
    const rows = await as(db, "service_role", null, () => db.query<{ user_id: string }>(`select user_id from public.platform_admins`));
    expect(rows.rows).toEqual([{ user_id: bob.id }]);
  });
});

describe("admin functions", () => {
  const since = "2026-12-01T00:00:00Z";

  it("sum this month's usage per user and overall", async () => {
    const usage = await as(db, "service_role", null, () => db.query(`select * from public.admin_token_usage($1, $2)`, [since, [alice.id]]));
    expect(usage.rows).toEqual([{ user_id: alice.id, tokens: 150 }]);
    const overview = await as(db, "service_role", null, () => db.query(`select * from public.admin_overview($1)`, [since]));
    expect(overview.rows).toEqual([{ pages: 2, broken_pages: 1, tokens: 157 }]);
  });

  it("cannot be called by users", async () => {
    await expect(as(db, "authenticated", alice.id, () => db.query(`select * from public.admin_overview($1)`, [since]))).rejects.toThrow(/permission denied/);
    await expect(as(db, "authenticated", alice.id, () => db.query(`select * from public.admin_token_usage($1, $2)`, [since, [bob.id]]))).rejects.toThrow(/permission denied/);
  });
});

it("the audit log accepts admin actions and still rejects unknown ones", async () => {
  await db.query(`insert into public.audit_log (action) values ('admin.suspend'), ('admin.restore'), ('admin.token_limit'), ('workspace.create')`);
  await expect(db.query(`insert into public.audit_log (action) values ('admin.anything')`)).rejects.toThrow(/audit_log_action_check/);
});
