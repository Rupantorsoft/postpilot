import { beforeAll, describe, expect, it } from "vitest";
import { addPage, as, createTestDb, createUser, type TestDb } from "./harness";

let db: TestDb;
let alice: { id: string; workspaceId: string };
let bob: { id: string; workspaceId: string };
let alicePage: string;
let bobPage: string;

beforeAll(async () => {
  db = await createTestDb();
  alice = await createUser(db, "alice@example.com", "Alice Rahman");
  bob = await createUser(db, "bob@shop.com.bd");
  alicePage = await addPage(db, alice.workspaceId, "111");
  bobPage = await addPage(db, bob.workspaceId, "222");
  await db.query(`insert into public.posts (workspace_id, social_account_id, caption, created_by) values ($1, $2, 'bob secret post', $3)`, [
    bob.workspaceId,
    bobPage,
    bob.id,
  ]);
  await db.query(`insert into public.audit_log (workspace_id, action) values ($1, 'page.connect')`, [bob.workspaceId]);
});

describe("signup trigger", () => {
  it("creates profile, workspace and owner membership from full_name", async () => {
    const p = await db.query<{ full_name: string; locale: string; timezone: string }>(`select * from public.profiles where id = $1`, [alice.id]);
    expect(p.rows[0]).toMatchObject({ full_name: "Alice Rahman", locale: "bn", timezone: "Asia/Dhaka" });
    const w = await db.query<{ name: string }>(`select name from public.workspaces where id = $1`, [alice.workspaceId]);
    expect(w.rows[0].name).toBe("Alice Rahman");
    const m = await db.query<{ role: string }>(`select role from public.workspace_members where workspace_id = $1 and user_id = $2`, [alice.workspaceId, alice.id]);
    expect(m.rows[0].role).toBe("owner");
  });

  it("falls back to the email prefix when there is no full_name", async () => {
    const w = await db.query<{ name: string }>(`select name from public.workspaces where id = $1`, [bob.workspaceId]);
    expect(w.rows[0].name).toBe("bob");
  });
});

describe("RLS: a user can never read another workspace's rows", () => {
  const tables = ["workspaces", "workspace_members", "posts", "audit_log"] as const;

  for (const table of tables) {
    it(`${table}: only own workspace rows are visible`, async () => {
      const rows = await as(db, "authenticated", alice.id, () => db.query<{ workspace_id?: string; id?: string }>(`select * from public.${table}`));
      const ids = rows.rows.map((r) => (table === "workspaces" ? r.id : r.workspace_id));
      expect(ids).not.toContain(bob.workspaceId);
    });
  }

  it("social_accounts: other workspace's pages are invisible", async () => {
    const rows = await as(db, "authenticated", alice.id, () => db.query<{ id: string }>(`select id from public.social_accounts`));
    expect(rows.rows.map((r) => r.id)).toEqual([alicePage]);
  });

  it("profiles: only own profile", async () => {
    const rows = await as(db, "authenticated", alice.id, () => db.query<{ id: string }>(`select id from public.profiles`));
    expect(rows.rows.map((r) => r.id)).toEqual([alice.id]);
  });

  it("anon sees nothing", async () => {
    await expect(as(db, "anon", null, () => db.query(`select * from public.posts`))).rejects.toThrow(/permission denied/);
  });

  it("cannot insert a post into another workspace", async () => {
    await expect(
      as(db, "authenticated", alice.id, () =>
        db.query(`insert into public.posts (workspace_id, caption, created_by) values ($1, 'x', $2)`, [bob.workspaceId, alice.id]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("cannot target another workspace's page from own workspace", async () => {
    await expect(
      as(db, "authenticated", alice.id, () =>
        db.query(`insert into public.posts (workspace_id, social_account_id, caption, created_by) values ($1, $2, 'x', $3)`, [alice.workspaceId, bobPage, alice.id]),
      ),
    ).rejects.toThrow(/does not belong/);
  });

  it("cannot update or delete another workspace's posts (0 rows affected)", async () => {
    const upd = await as(db, "authenticated", alice.id, () => db.query(`update public.posts set caption = 'hacked' where workspace_id = $1`, [bob.workspaceId]));
    expect(upd.affectedRows).toBe(0);
    const del = await as(db, "authenticated", alice.id, () => db.query(`delete from public.posts where workspace_id = $1`, [bob.workspaceId]));
    expect(del.affectedRows).toBe(0);
    const still = await db.query<{ caption: string }>(`select caption from public.posts where workspace_id = $1`, [bob.workspaceId]);
    expect(still.rows[0].caption).toBe("bob secret post");
  });

  it("cannot disconnect another workspace's page", async () => {
    const del = await as(db, "authenticated", alice.id, () => db.query(`delete from public.social_accounts where id = $1`, [bobPage]));
    expect(del.affectedRows).toBe(0);
  });

  it("cannot read data_deletion_requests at all", async () => {
    await expect(as(db, "authenticated", alice.id, () => db.query(`select * from public.data_deletion_requests`))).rejects.toThrow(/permission denied/);
  });
});

describe("token secrecy", () => {
  it("encrypted_page_token is never selectable by users, even for their own page", async () => {
    await expect(as(db, "authenticated", alice.id, () => db.query(`select encrypted_page_token from public.social_accounts`))).rejects.toThrow(/permission denied/);
    await expect(as(db, "authenticated", alice.id, () => db.query(`select * from public.social_accounts`))).rejects.toThrow(/permission denied/);
  });

  it("users cannot insert or update social accounts directly", async () => {
    await expect(
      as(db, "authenticated", alice.id, () => db.query(`update public.social_accounts set token_status = 'active' where id = $1`, [alicePage])),
    ).rejects.toThrow(/permission denied/);
  });

  it("service role can read the token", async () => {
    const r = await as(db, "service_role", null, () => db.query<{ encrypted_page_token: string }>(`select encrypted_page_token from public.social_accounts where id = $1`, [alicePage]));
    expect(r.rows[0].encrypted_page_token).toBe("v1.secret");
  });
});

describe("posts guard: users can't fake publishing", () => {
  it("rejects setting status published/publishing/failed", async () => {
    for (const status of ["published", "publishing", "failed"]) {
      await expect(
        as(db, "authenticated", alice.id, () =>
          db.query(`insert into public.posts (workspace_id, social_account_id, caption, status, scheduled_at, created_by) values ($1, $2, 'x', $3, now(), $4)`, [
            alice.workspaceId,
            alicePage,
            status,
            alice.id,
          ]),
        ),
      ).rejects.toThrow(/only be set by the publisher/);
    }
  });

  it("stamps approval when the user schedules", async () => {
    const r = await as(db, "authenticated", alice.id, () =>
      db.query<{ approved_by: string; approved_at: string }>(
        `insert into public.posts (workspace_id, social_account_id, caption, status, scheduled_at, created_by) values ($1, $2, 'hi', 'scheduled', now() + interval '1 day', $3) returning approved_by, approved_at`,
        [alice.workspaceId, alicePage, alice.id],
      ),
    );
    expect(r.rows[0].approved_by).toBe(alice.id);
    expect(r.rows[0].approved_at).toBeTruthy();
  });

  it("users cannot execute the publisher RPCs", async () => {
    await expect(as(db, "authenticated", alice.id, () => db.query(`select * from public.claim_due_posts(10, 3)`))).rejects.toThrow(/permission denied/);
  });
});

describe("storage policies", () => {
  it("can upload only into own workspace folder", async () => {
    await as(db, "authenticated", alice.id, () =>
      db.query(`insert into storage.objects (bucket_id, name) values ('post-media', $1)`, [`${alice.workspaceId}/a.jpg`]),
    );
    await expect(
      as(db, "authenticated", alice.id, () => db.query(`insert into storage.objects (bucket_id, name) values ('post-media', $1)`, [`${bob.workspaceId}/a.jpg`])),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(db, "authenticated", alice.id, () => db.query(`insert into storage.objects (bucket_id, name) values ('post-media', 'not-a-uuid/a.jpg')`)),
    ).rejects.toThrow(/row-level security/);
  });

  it("cannot list another workspace's files", async () => {
    await db.query(`insert into storage.objects (bucket_id, name) values ('post-media', $1)`, [`${bob.workspaceId}/b.jpg`]);
    const r = await as(db, "authenticated", alice.id, () => db.query<{ name: string }>(`select name from storage.objects`));
    expect(r.rows.map((x) => x.name)).toEqual([`${alice.workspaceId}/a.jpg`]);
  });
});

describe("account deletion cascades", () => {
  it("deleting the auth user removes profile, workspace, pages and posts", async () => {
    const carol = await createUser(db, "carol@example.com", "Carol");
    const page = await addPage(db, carol.workspaceId, "333");
    await db.query(`insert into public.posts (workspace_id, social_account_id, caption, created_by) values ($1, $2, 'c', $3)`, [carol.workspaceId, page, carol.id]);
    await db.query(`delete from auth.users where id = $1`, [carol.id]);
    for (const [table, col] of [
      ["profiles", "id"],
      ["workspaces", "owner_id"],
    ] as const) {
      const r = await db.query(`select 1 from public.${table} where ${col} = $1`, [carol.id]);
      expect(r.rows).toHaveLength(0);
    }
    expect((await db.query(`select 1 from public.social_accounts where id = $1`, [page])).rows).toHaveLength(0);
    expect((await db.query(`select 1 from public.posts where workspace_id = $1`, [carol.workspaceId])).rows).toHaveLength(0);
  });
});
