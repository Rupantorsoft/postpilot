import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { allowanceWindow, settlePayment } from "@/lib/billing/plans";
import { findTransactionId, parsePayment, type Gateway } from "@/lib/billing/rupantorpay";
import { isPublicPath } from "@/lib/auth/routes";

const d = (s: string) => new Date(s);
const month = [d("2026-12-01T00:00:00+06:00"), d("2027-01-01T00:00:00+06:00")] as const;
const period = (plan_id: string, monthly_tokens: number, period_start: string, period_end: string) => ({ plan_id, monthly_tokens, period_start, period_end });

describe("allowanceWindow", () => {
  const now = d("2026-12-20T00:00:00Z");
  it("is the calendar month without a plan, or before one starts", () => {
    const free = { limit: 100, since: month[0], resetsAt: month[1], plan: null };
    expect(allowanceWindow([], 100, ...month, now)).toEqual(free);
    expect(allowanceWindow([period("basic", 500, "2026-12-25T00:00:00Z", "2027-01-25T00:00:00Z")], 100, ...month, now)).toEqual(free);
  });
  it("is the paid month on a plan, and the bigger one of two", () => {
    const basic = period("basic", 500, "2026-12-10T00:00:00Z", "2027-01-10T00:00:00Z");
    const pro = period("pro", 1500, "2026-12-15T00:00:00Z", "2027-01-15T00:00:00Z");
    expect(allowanceWindow([basic], 100, ...month, now)).toEqual({ limit: 500, since: d(basic.period_start), resetsAt: d(basic.period_end), plan: "basic" });
    expect(allowanceWindow([basic, pro], 100, ...month, now)).toMatchObject({ limit: 1500, plan: "pro" });
  });
  it("never lowers a bigger allowance an admin gave", () => {
    expect(allowanceWindow([period("basic", 500, "2026-12-10T00:00:00Z", "2027-01-10T00:00:00Z")], 9000, ...month, now)).toMatchObject({ limit: 9000, plan: null });
  });
  it("counts the free allowance from the end of a plan", () => {
    const w = allowanceWindow([period("basic", 500, "2026-11-18T00:00:00Z", "2026-12-18T00:00:00Z")], 100, ...month, now);
    expect(w).toEqual({ limit: 100, since: d("2026-12-18T00:00:00Z"), resetsAt: month[1], plan: null });
  });
});

describe("settlePayment", () => {
  const good = { status: "COMPLETED", transaction_id: "TX11", amount: "299.00", currency: "BDT", metadata: { product: "postpilot", payment_id: "p1" } };
  const run = async (answer: Record<string, unknown> | Error, status = "pending", transaction_id: string | null = null) => {
    const rpc = vi.fn(async () => ({ data: "paid", error: null }));
    const update = vi.fn(() => ({ eq: () => ({ eq: async () => ({ error: null }) }) }));
    const db = { rpc, from: () => ({ update, select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { status, transaction_id }, error: null }) }) }) }) };
    const verify = vi.fn(async () => {
      if (answer instanceof Error) throw answer;
      return parsePayment(answer);
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await settlePayment(db as unknown as SupabaseClient, { verify } as unknown as Gateway, "p1", "TX11").catch((e: Error) => e);
    return { result, rpc, update, verify };
  };
  it("keeps the transaction id when the gateway can't be asked, so it can be checked again", async () => {
    const { result, rpc, update } = await run(new Error("HTTP 502"));
    expect(result).toEqual(new Error("HTTP 502"));
    expect(update).toHaveBeenCalledWith({ transaction_id: "TX11" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("lets go of a kept id that turns out to be another payment's", async () => {
    const { result, rpc, update } = await run({ ...good, metadata: { product: "postpilot", payment_id: "p2" } }, "pending", "TX11");
    expect(result).toBe("pending");
    expect(update).toHaveBeenCalledWith({ transaction_id: null });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("completes a confirmed payment with the gateway's own amount", async () => {
    const { result, rpc } = await run(good);
    expect(result).toBe("paid");
    expect(rpc).toHaveBeenCalledWith("postpilot_complete_payment", expect.objectContaining({ p_payment: "p1", p_transaction: "TX11", p_amount: "299.00" }));
  });
  it.each([
    ["another product", { ...good, metadata: { product: "bazaros", payment_id: "p1" } }],
    ["another payment", { ...good, metadata: { product: "postpilot", payment_id: "p2" } }],
    ["no reference", { ...good, metadata: undefined }],
    ["another transaction", { ...good, transaction_id: "TX22" }],
    ["not finished", { ...good, status: "PENDING" }],
    ["no amount", { ...good, amount: undefined }],
    ["an error answer", { status: false, message: "Invalid" }],
  ])("starts nothing for %s", async (_name, answer) => {
    const { result, rpc } = await run(answer);
    expect(result).toBe("pending");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("does not ask again about a finished payment", async () => {
    const { result, verify } = await run(good, "review");
    expect(result).toBe("review");
    expect(verify).not.toHaveBeenCalled();
  });
});

it("reads the transaction id under its documented names only when it looks like one", () => {
  expect(findTransactionId({ transactionId: "TX11" })).toBe("TX11");
  expect(findTransactionId({}, { transaction_id: "TX11" })).toBe("TX11");
  expect(findTransactionId({ transactionId: "../../x" })).toBeNull();
});

it("only the gateway's two addresses work without a login", () => {
  expect(isPublicPath("/api/billing/return/x/success")).toBe(true);
  expect(isPublicPath("/api/billing/notify/x")).toBe(true);
  expect(isPublicPath("/api/billing/checkout")).toBe(false);
  expect(isPublicPath("/api/billing/recheck")).toBe(false);
});
