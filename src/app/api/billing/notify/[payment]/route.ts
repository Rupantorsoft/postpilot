import { settlePayment } from "@/lib/billing/plans";
import { findTransactionId } from "@/lib/billing/rupantorpay";
import { UUID, paymentGateway } from "@/lib/billing/server";
import { getAdminSupabase } from "@/lib/supabase/admin";

/**
 * RupantorPay's webhook. Its format is not documented and it is not signed, so only the transaction id is read, from
 * JSON, a form or the query string. Anything but a final answer is an error status, so that RupantorPay may try again.
 */
async function notify(request: Request, { params }: { params: Promise<{ payment: string }> }) {
  const { payment } = await params;
  const raw = request.method === "POST" ? (await request.text()).slice(0, 20_000) : "";
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) body = parsed as Record<string, unknown>;
  } catch {
    body = Object.fromEntries(new URLSearchParams(raw));
  }
  const transactionId = findTransactionId(body, Object.fromEntries(new URL(request.url).searchParams));
  if (!transactionId || !UUID.test(payment)) {
    console.error("billing webhook without a transaction id; fields:", Object.keys(body).slice(0, 20).join(","));
    return Response.json({ ok: false }, { status: 400 });
  }
  try {
    const gateway = paymentGateway();
    const status = gateway && (await settlePayment(getAdminSupabase(), gateway, payment, transactionId));
    const ok = status === "paid" || status === "review";
    return Response.json({ ok }, { status: ok ? 200 : 503 });
  } catch (err) {
    console.error("billing webhook failed", payment, err);
    return Response.json({ ok: false }, { status: 500 });
  }
}

export { notify as GET, notify as POST };
