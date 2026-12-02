import { beforeAll, describe, expect, it } from "vitest";
import { as, createTestDb, createUser, type TestDb } from "./harness";

let db: TestDb;
let alice: { id: string; workspaceId: string };
let bob: { id: string; workspaceId: string };

beforeAll(async () => {
  db = await createTestDb();
  alice = await createUser(db, "alice@example.com", "Alice");
  bob = await createUser(db, "bob@example.com", "Bob");
  for (const u of [alice, bob]) {
    await db.query(
      `insert into public.ai_usage_events (workspace_id, user_id, provider, model, input_tokens, output_tokens, total_tokens) values ($1, $2, 'gemini', 'm', 100, 50, 150)`,
      [u.workspaceId, u.id],
    );
  }
});

describe("ai_usage_events", () => {
  it("members see only their own workspace's usage", async () => {
    const rows = await as(db, "authenticated", alice.id, () => db.query<{ workspace_id: string }>(`select workspace_id from public.ai_usage_events`));
    expect(rows.rows.map((r) => r.workspace_id)).toEqual([alice.workspaceId]);
  });

  it("users cannot write usage rows (server only)", async () => {
    await expect(
      as(db, "authenticated", alice.id, () =>
        db.query(`insert into public.ai_usage_events (workspace_id, provider, model, total_tokens) values ($1, 'gemini', 'm', 0)`, [alice.workspaceId]),
      ),
    ).rejects.toThrow();
    await expect(as(db, "authenticated", alice.id, () => db.query(`delete from public.ai_usage_events`))).rejects.toThrow();
  });
});

describe("ai_monthly_token_limit", () => {
  it("users can read but never raise their own token limit", async () => {
    const read = await as(db, "authenticated", alice.id, () => db.query<{ ai_monthly_token_limit: number | null }>(`select ai_monthly_token_limit from public.profiles where id = $1`, [alice.id]));
    expect(read.rows[0].ai_monthly_token_limit).toBeNull();
    await expect(
      as(db, "authenticated", alice.id, () => db.query(`update public.profiles set ai_monthly_token_limit = 999999999 where id = $1`, [alice.id])),
    ).rejects.toThrow();
  });
});
