import { settlePayment } from "@/lib/billing/plans";
import { findTransactionId } from "@/lib/billing/rupantorpay";
import { UUID, paymentGateway } from "@/lib/billing/server";
import { redirectInApp } from "@/lib/redirect-in-app";
import { getAdminSupabase } from "@/lib/supabase/admin";

/** RupantorPay sends the customer back here. The query string only names a transaction; settlePayment() verifies it. */
export async function GET(request: Request, { params }: { params: Promise<{ payment: string; result: string }> }) {
  const { payment, result } = await params;
  let outcome = result === "cancel" ? "canceled" : "pending";
  try {
    const gateway = paymentGateway();
    const transactionId = findTransactionId(Object.fromEntries(new URL(request.url).searchParams));
    if (gateway && UUID.test(payment)) {
      const status = await settlePayment(getAdminSupabase(), gateway, payment, transactionId);
      if (status === "paid" || status === "review") outcome = status;
    }
  } catch (err) {
    console.error("billing return failed", payment, err);
  }
  return redirectInApp(`/plan?result=${outcome}`, 303);
}
