import { beforeEach, describe, expect, it } from "vitest";
import { as, createTestDb, createUser, type TestDb } from "./harness";

let db: TestDb;
let alice: { id: string };
let bob: { id: string };

beforeEach(async () => {
  db = await createTestDb();
  alice = await createUser(db, "alice@example.com", "Alice");
  bob = await createUser(db, "bob@example.com", "Bob");
});

const start = async (user: string, plan: "basic" | "pro") =>
  (
    await db.query<{ id: string }>(
      `insert into public.postpilot_payments (user_id, plan_id, amount_bdt, monthly_tokens) select $1, id, price_bdt, monthly_tokens from public.postpilot_plans where id = $2 returning id`,
      [user, plan],
    )
  ).rows[0].id;
const finish = async (id: string, tx: string, amount: string, currency = "BDT") =>
  (await as(db, "service_role", null, () => db.query<{ s: string }>(`select public.postpilot_complete_payment($1, $2, $3, $4, '{}') as s`, [id, tx, amount, currency]))).rows[0].s;
const row = async (id: string) =>
  (
    await db.query<{ status: string; wait: number; days: number }>(
      `select status, extract(epoch from period_start - now())::float8 / 86400 as wait, extract(epoch from period_end - period_start)::float8 / 86400 as days from public.postpilot_payments where id = $1`,
      [id],
    )
  ).rows[0];

describe("plan payments", () => {
  it("starts a month once, for the exact amount, and one transaction pays once", async () => {
    const id = await start(alice.id, "basic");
    expect(await finish(id, "TX1", "299.00")).toBe("paid");
    expect(await finish(id, "TX1", "299.00")).toBe("paid");
    const paid = await row(id);
    expect(paid.wait).toBeLessThanOrEqual(0);
    expect(paid.days).toBeGreaterThanOrEqual(28);
    await expect(finish(await start(bob.id, "basic"), "TX1", "299")).rejects.toThrow(/duplicate key/);
  });

  it("puts a wrong amount or currency in review for good", async () => {
    const id = await start(alice.id, "pro");
    expect(await finish(id, "TX1", "299")).toBe("review");
    expect(await finish(id, "TX2", "699")).toBe("review");
    expect(await finish(await start(alice.id, "pro"), "TX3", "699", "USD")).toBe("review");
  });

  it("adds a renewal after the current month, and starts an upgrade at once", async () => {
    await finish(await start(alice.id, "basic"), "TX1", "299");
    const renewal = await start(alice.id, "basic");
    await finish(renewal, "TX2", "299");
    expect((await row(renewal)).wait).toBeGreaterThan(27);
    const upgrade = await start(alice.id, "pro");
    await finish(upgrade, "TX3", "699");
    expect((await row(upgrade)).wait).toBeLessThanOrEqual(0);
  });

  it("is closed to the API roles", async () => {
    const id = await start(alice.id, "basic");
    for (const sql of [
      `select * from public.postpilot_payments`,
      `select * from public.postpilot_plans`,
      `update public.postpilot_payments set status = 'paid'`,
      `select public.postpilot_complete_payment('${id}', 'TX', 299, 'BDT', '{}')`,
    ]) {
      await expect(as(db, "authenticated", alice.id, () => db.query(sql)), sql).rejects.toThrow(/permission denied/);
    }
  });

  it("keeps the payment, without the person, when they delete their data or login", async () => {
    await finish(await start(alice.id, "basic"), "TX1", "299");
    await finish(await start(bob.id, "basic"), "TX2", "299");
    await as(db, "service_role", null, () => db.query(`select public.postpilot_delete_data($1)`, [alice.id]));
    await db.query(`delete from auth.users where id = $1`, [bob.id]);
    expect((await db.query(`select user_id, status from public.postpilot_payments`)).rows).toEqual([
      { user_id: null, status: "paid" },
      { user_id: null, status: "paid" },
    ]);
  });
});
