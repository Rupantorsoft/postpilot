import { listPlans, paymentGateway, sameOrigin } from "@/lib/billing/server";
import { requireUser } from "@/lib/data/session";
import { publicEnv } from "@/lib/env";
import { redirectInApp } from "@/lib/redirect-in-app";
import { getAdminSupabase } from "@/lib/supabase/admin";

/** Unpaid checkouts one person may open in an hour. */
const MAX_OPEN_PER_HOUR = 10;

/** Form post from /plan (field: plan). The price comes from the database; answers with a redirect to RupantorPay. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "forbidden" }, { status: 403 });
  const user = await requireUser();
  const gateway = paymentGateway();
  if (!gateway) return redirectInApp("/plan?result=closed", 303);

  let url: string;
  try {
    const wanted = (await request.formData()).get("plan");
    const plan = (await listPlans()).find((p) => p.id === wanted);
    if (!plan) return redirectInApp("/plan?result=error", 303);

    const db = getAdminSupabase();
    const open = await db
      .from("postpilot_payments")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "pending")
      .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
    if (open.error) throw new Error(open.error.message);
    if ((open.count ?? 0) >= MAX_OPEN_PER_HOUR) return redirectInApp("/plan?result=busy", 303);

    const { data, error } = await db
      .from("postpilot_payments")
      .insert({ user_id: user.id, plan_id: plan.id, amount_bdt: plan.price_bdt, monthly_tokens: plan.monthly_tokens })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    // The id is in the path because the gateway appends its own query string.
    const base = `${publicEnv.appUrl}/api/billing`;
    url = await gateway.createCheckout({
      paymentId: data.id,
      amount: Number(plan.price_bdt).toFixed(2),
      name: user.fullName,
      email: user.email,
      successUrl: `${base}/return/${data.id}/success`,
      cancelUrl: `${base}/return/${data.id}/cancel`,
      webhookUrl: `${base}/notify/${data.id}`,
    });
  } catch (err) {
    console.error("billing checkout failed", err);
    return redirectInApp("/plan?result=error", 303);
  }
  return new Response(null, { status: 303, headers: { Location: url } });
}
