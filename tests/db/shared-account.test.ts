import { beforeEach, describe, expect, it } from "vitest";
import { addPage, as, createTestDb, createUser, type TestDb } from "./harness";

let db: TestDb;
let alice: { id: string; workspaceId: string };
let bob: { id: string; workspaceId: string };

beforeEach(async () => {
  db = await createTestDb();
  alice = await createUser(db, "alice@example.com", "Alice");
  bob = await createUser(db, "bob@example.com", "Bob");
});

const count = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows.length;
const usedElsewhere = async (id: string) =>
  (await as(db, "service_role", null, () => db.query<{ used: boolean }>(`select public.postpilot_login_used_elsewhere($1) as used`, [id]))).rows[0].used;

describe("suspension", () => {
  it("hides all workspace data at once, and restoring brings it back", async () => {
    await addPage(db, alice.workspaceId);
    const visible = () =>
      as(db, "authenticated", alice.id, async () => [
        (await db.query(`select id from public.workspaces`)).rows.length,
        (await db.query(`select id from public.social_accounts`)).rows.length,
      ]);
    expect(await visible()).toEqual([1, 1]);
    await db.query(`insert into public.postpilot_suspensions (user_id) values ($1)`, [alice.id]);
    expect(await visible()).toEqual([0, 0]);
    await expect(
      as(db, "authenticated", alice.id, () => db.query(`insert into public.posts (workspace_id, created_by) values ($1, $2)`, [alice.workspaceId, alice.id])),
    ).rejects.toThrow(/row-level security/);
    await db.query(`delete from public.postpilot_suspensions`);
    expect(await visible()).toEqual([1, 1]);
  });

  it("a person sees only their own suspension and cannot lift it", async () => {
    await db.query(`insert into public.postpilot_suspensions (user_id) values ($1), ($2)`, [alice.id, bob.id]);
    const rows = await as(db, "authenticated", alice.id, () => db.query(`select user_id from public.postpilot_suspensions`));
    expect(rows.rows).toEqual([{ user_id: alice.id }]);
    await expect(as(db, "authenticated", alice.id, () => db.query(`delete from public.postpilot_suspensions`))).rejects.toThrow(/permission denied/);
  });
});

describe("account deletion", () => {
  it("sees when another product uses the login", async () => {
    // None of the other products' tables exist here at first, as in local development.
    expect(await usedElsewhere(alice.id)).toBe(false);
    await db.exec(`
      create table public.reachflow_wallets (user_id uuid, balance_bdt numeric);
      create table public.business_members (user_id uuid);
      create schema cms;
      create table cms.members (user_id uuid);
    `);
    await db.query(`insert into public.reachflow_wallets values ($1, 0), ($2, 50)`, [alice.id, bob.id]);
    expect(await usedElsewhere(alice.id)).toBe(false); // an empty wallet is nothing to lose
    expect(await usedElsewhere(bob.id)).toBe(true);
    await db.query(`insert into public.business_members values ($1)`, [alice.id]);
    expect(await usedElsewhere(alice.id)).toBe(true);
    await db.exec(`delete from public.business_members`);
    await db.query(`insert into cms.members values ($1)`, [alice.id]);
    expect(await usedElsewhere(alice.id)).toBe(true);
  });

  it("removes Post Pilot data, keeps the login and leaves other people's workspaces whole", async () => {
    await addPage(db, alice.workspaceId);
    await db.query(`insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, 'editor')`, [bob.workspaceId, alice.id]);
    await db.query(`insert into public.posts (workspace_id, caption, created_by) values ($1, 'shared', $2)`, [bob.workspaceId, alice.id]);
    await as(db, "service_role", null, () => db.query(`select public.postpilot_delete_data($1)`, [alice.id]));

    expect(await count(`select 1 from auth.users where id = $1`, [alice.id])).toBe(1);
    expect(await count(`select 1 from public.profiles where id = $1`, [alice.id])).toBe(0);
    expect(await count(`select 1 from public.workspaces where owner_id = $1`, [alice.id])).toBe(0);
    expect(await count(`select 1 from public.workspace_members where user_id = $1`, [alice.id])).toBe(0);
    expect(await count(`select 1 from public.social_accounts`)).toBe(0);
    expect((await db.query(`select caption, created_by from public.posts`)).rows).toEqual([{ caption: "shared", created_by: null }]);
    expect(await count(`select 1 from public.workspaces where id = $1`, [bob.workspaceId])).toBe(1);
  });

  it("coming back starts one empty workspace, never for a suspended person", async () => {
    const start = (id: string) => as(db, "service_role", null, () => db.query(`select public.postpilot_start_again($1)`, [id]));
    const owned = () => db.query(`select w.name, m.role from public.workspaces w join public.workspace_members m on m.workspace_id = w.id where w.owner_id = $1`, [alice.id]);
    await db.query(`select public.postpilot_delete_data($1)`, [alice.id]);
    await db.query(`insert into public.postpilot_suspensions (user_id) values ($1)`, [alice.id]);
    await start(alice.id);
    expect((await owned()).rows).toEqual([]);
    await db.exec(`delete from public.postpilot_suspensions`);
    await start(alice.id);
    await start(alice.id);
    expect((await owned()).rows).toEqual([{ name: "Alice", role: "owner" }]);
    expect(await count(`select 1 from public.profiles where id = $1`, [alice.id])).toBe(1);
  });

  it("users cannot call the functions themselves", async () => {
    for (const fn of ["postpilot_login_used_elsewhere", "postpilot_delete_data", "postpilot_start_again"]) {
      await expect(as(db, "authenticated", alice.id, () => db.query(`select public.${fn}($1)`, [bob.id])), fn).rejects.toThrow(/permission denied/);
    }
  });
});
