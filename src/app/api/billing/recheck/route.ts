import { settlePayment } from "@/lib/billing/plans";
import { listPayments, paymentGateway, sameOrigin } from "@/lib/billing/server";
import { requireUser } from "@/lib/data/session";
import { redirectInApp } from "@/lib/redirect-in-app";
import { getAdminSupabase } from "@/lib/supabase/admin";

/** Form post from /plan (field: payment): asks again about the person's own payment that is still waiting. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "forbidden" }, { status: 403 });
  const user = await requireUser();
  let outcome = "pending";
  try {
    const id = (await request.formData()).get("payment");
    const row = (await listPayments(user.id)).find((p) => p.id === id);
    const gateway = paymentGateway();
    if (row && gateway) outcome = (await settlePayment(getAdminSupabase(), gateway, row.id, row.transaction_id)) ?? "pending";
  } catch (err) {
    console.error("billing recheck failed", err);
  }
  return redirectInApp(`/plan?result=${outcome}`, 303);
}
