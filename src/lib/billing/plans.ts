import type { SupabaseClient } from "@supabase/supabase-js";
import type { Gateway } from "./rupantorpay";

export const PLAN_NAMES: Record<string, string> = { basic: "বেসিক", pro: "প্রো" };

export type Plan = { id: string; price_bdt: number; monthly_tokens: number };
export type PaymentStatus = "pending" | "paid" | "review";
export type Payment = {
  id: string;
  user_id: string | null;
  plan_id: string;
  amount_bdt: number;
  monthly_tokens: number;
  status: PaymentStatus;
  transaction_id: string | null;
  period_start: string | null;
  period_end: string | null;
  created_at: string;
};
export type PaidPeriod = Pick<Payment, "plan_id" | "monthly_tokens" | "period_start" | "period_end">;

/** The biggest paid month that is running now, if any. */
export function currentPeriod<T extends PaidPeriod>(periods: T[], now: Date): T | null {
  const t = now.getTime();
  return (
    periods
      .filter((p) => p.period_start && p.period_end && Date.parse(p.period_start) <= t && t < Date.parse(p.period_end))
      .sort((a, b) => b.monthly_tokens - a.monthly_tokens || Date.parse(b.period_start!) - Date.parse(a.period_start!))[0] ?? null
  );
}

/**
 * Which tokens count now. A paid month counts from its own start. The free allowance follows the calendar month, but
 * leaves out what was used on a plan that ended this month.
 */
export function allowanceWindow(periods: PaidPeriod[], freeLimit: number, monthStart: Date, nextMonth: Date, now: Date) {
  const paid = currentPeriod(periods, now);
  if (paid && paid.monthly_tokens > freeLimit) {
    return { limit: paid.monthly_tokens, since: new Date(paid.period_start!), resetsAt: new Date(paid.period_end!), plan: paid.plan_id };
  }
  const ended = periods.map((p) => Date.parse(p.period_end ?? "")).filter((t) => t <= now.getTime());
  return { limit: freeLimit, since: new Date(Math.max(monthStart.getTime(), ...ended)), resetsAt: nextMonth, plan: null };
}

/**
 * Asks the gateway about a transaction someone says belongs to this payment (the browser's return, the webhook and
 * "check again" are all unsigned). Only a COMPLETED payment carrying our own reference counts. Null: no such payment.
 */
export async function settlePayment(db: SupabaseClient, gateway: Gateway, id: string, transactionId: string | null): Promise<PaymentStatus | null> {
  const { data: row, error } = await db.from("postpilot_payments").select("status, transaction_id").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) return null;
  if (row.status !== "pending" || !transactionId) return row.status;

  const remember = async (value: string | null) => {
    const saved = await db.from("postpilot_payments").update({ transaction_id: value }).eq("id", id).eq("status", "pending");
    if (saved.error) throw new Error(saved.error.message);
  };
  let p;
  try {
    p = await gateway.verify(transactionId);
  } catch (err) {
    // The gateway could not answer. Keep the id, or a payment that was really made could never be checked again.
    if (!row.transaction_id) await remember(transactionId).catch((e) => console.error("Could not keep the transaction id", id, e));
    throw err;
  }
  if (p.product !== "postpilot" || p.paymentId !== id || (p.transactionId !== null && p.transactionId !== transactionId)) {
    console.error("RupantorPay payment does not belong to this checkout", id, p.status);
    // An id kept while the gateway was down turned out to be another payment's: let go of it.
    if (row.transaction_id === transactionId && p.paymentId && p.paymentId !== id) await remember(null);
    return "pending";
  }
  if (p.status === "COMPLETED" && p.amount && /^\d+(\.\d+)?$/.test(p.amount) && p.currency) {
    // The amount stays text all the way to numeric, so the comparison is exact.
    const done = await db.rpc("postpilot_complete_payment", {
      p_payment: id,
      p_transaction: transactionId,
      p_amount: p.amount,
      p_currency: p.currency,
      p_payload: { trx_id: p.trxId, amount: p.amount, currency: p.currency, payment_method: p.method },
    });
    if (done.error) throw new Error(done.error.message);
    return done.data as PaymentStatus;
  }
  if (row.transaction_id !== transactionId) await remember(transactionId);
  return "pending";
}
