import { beforeEach, describe, expect, it } from "vitest";
import { addPage, as, createTestDb, createUser, type TestDb } from "./harness";

let db: TestDb;
let user: { id: string; workspaceId: string };
let page: string;

async function userPost(status: string, scheduledSql: string | null) {
  const r = await as(db, "authenticated", user.id, () =>
    db.query<{ id: string }>(
      `insert into public.posts (workspace_id, social_account_id, caption, status, scheduled_at, created_by)
       values ($1, $2, $3, $4, ${scheduledSql ?? "null"}, $5) returning id`,
      [user.workspaceId, page, `${status} post`, status, user.id],
    ),
  );
  return r.rows[0].id;
}

const claim = (limit = 10) => as(db, "service_role", null, () => db.query<{ id: string; status: string; attempts: number }>(`select * from public.claim_due_posts($1, 3)`, [limit]));

beforeEach(async () => {
  db = await createTestDb();
  user = await createUser(db, "seller@example.com", "Seller");
  page = await addPage(db, user.workspaceId);
});

describe("claim_due_posts", () => {
  it("claims only due, user-scheduled posts and marks them publishing", async () => {
    const due = await userPost("scheduled", "now() - interval '1 minute'");
    await userPost("scheduled", "now() + interval '1 hour'"); // not due yet
    await userPost("draft", "now() - interval '1 minute'"); // never published
    await userPost("approved", "now() - interval '1 minute'"); // approved but not scheduled
    await userPost("cancelled", "now() - interval '1 minute'");

    const r = await claim();
    expect(r.rows.map((p) => p.id)).toEqual([due]);
    expect(r.rows[0]).toMatchObject({ status: "publishing", attempts: 1 });
  });

  it("never claims the same post twice", async () => {
    await userPost("scheduled", "now() - interval '1 minute'");
    expect((await claim()).rows).toHaveLength(1);
    expect((await claim()).rows).toHaveLength(0);
  });

  it("respects the limit and oldest-first order", async () => {
    const a = await userPost("scheduled", "now() - interval '3 minutes'");
    const b = await userPost("scheduled", "now() - interval '2 minutes'");
    await userPost("scheduled", "now() - interval '1 minutes'");
    expect((await claim(2)).rows.map((p) => p.id)).toEqual([a, b]);
  });

  it("waits for next_attempt_at (backoff) and stops after max attempts", async () => {
    const id = await userPost("scheduled", "now() - interval '1 minute'");
    await db.query(`update public.posts set next_attempt_at = now() + interval '5 minutes' where id = $1`, [id]);
    expect((await claim()).rows).toHaveLength(0);
    await db.query(`update public.posts set next_attempt_at = null, attempts = 3 where id = $1`, [id]);
    expect((await claim()).rows).toHaveLength(0);
  });

  it("ignores posts inserted without a user approval stamp", async () => {
    await db.query(`insert into public.posts (workspace_id, social_account_id, caption, status, scheduled_at) values ($1, $2, 'sneaky', 'scheduled', now())`, [
      user.workspaceId,
      page,
    ]);
    expect((await claim()).rows).toHaveLength(0);
  });

  it("rescheduling a failed post resets its retry counter", async () => {
    const id = await userPost("scheduled", "now() - interval '1 minute'");
    await db.query(`update public.posts set status = 'failed', attempts = 3, last_error = 'x' where id = $1`, [id]);
    await as(db, "authenticated", user.id, () => db.query(`update public.posts set status = 'scheduled', scheduled_at = now() where id = $1`, [id]));
    const r = await db.query<{ attempts: number; last_error: string | null }>(`select attempts, last_error from public.posts where id = $1`, [id]);
    expect(r.rows[0]).toEqual({ attempts: 0, last_error: null });
    expect((await claim()).rows).toHaveLength(1);
  });

  it("release_stuck_posts fails (not retries) posts stuck in publishing", async () => {
    const id = await userPost("scheduled", "now() - interval '1 minute'");
    await claim();
    await db.query(`update public.posts set updated_at = now() - interval '1 hour' where id = $1`, [id]);
    // set_updated_at trigger overwrites updated_at on UPDATE; bypass it for the test.
    await db.exec(`alter table public.posts disable trigger posts_updated_at`);
    await db.query(`update public.posts set updated_at = now() - interval '1 hour' where id = $1`, [id]);
    await db.exec(`alter table public.posts enable trigger posts_updated_at`);
    const n = await as(db, "service_role", null, () => db.query<{ release_stuck_posts: number }>(`select public.release_stuck_posts()`));
    expect(n.rows[0].release_stuck_posts).toBe(1);
    const r = await db.query<{ status: string }>(`select status from public.posts where id = $1`, [id]);
    expect(r.rows[0].status).toBe("failed");
  });

  it("published posts are frozen for users", async () => {
    const id = await userPost("scheduled", "now() - interval '1 minute'");
    await db.query(`update public.posts set status = 'published', fb_post_id = '1_2' where id = $1`, [id]);
    await expect(as(db, "authenticated", user.id, () => db.query(`update public.posts set caption = 'edit' where id = $1`, [id]))).rejects.toThrow(/cannot be edited/);
  });
});
