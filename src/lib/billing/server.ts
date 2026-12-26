import "server-only";

import { rupantorpayFromEnv, type Gateway } from "@/lib/billing/rupantorpay";
import type { Payment, Plan } from "@/lib/billing/plans";
import { publicEnv } from "@/lib/env";
import { getAdminSupabase } from "@/lib/supabase/admin";

/** Null while RUPANTORPAY_API_KEY is not set: the plan page then says paid plans aren't open. */
export const paymentGateway = (): Gateway | null => rupantorpayFromEnv(new URL(publicEnv.appUrl).host);

export async function listPlans(): Promise<Plan[]> {
  const { data, error } = await getAdminSupabase().from("postpilot_plans").select("id, price_bdt, monthly_tokens").eq("is_active", true).order("price_bdt");
  if (error) throw new Error(error.message);
  return data as Plan[];
}

/** The caller must pass the signed-in user's own id. */
export async function listPayments(userId: string): Promise<Payment[]> {
  const { data, error } = await getAdminSupabase()
    .from("postpilot_payments")
    .select("id, user_id, plan_id, amount_bdt, monthly_tokens, status, transaction_id, period_start, period_end, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return data as Payment[];
}

/** Cross-site form posts are refused. Behind the website's rewrite the request's own host is not the public one. */
export function sameOrigin(request: Request): boolean {
  return request.headers.get("origin") === new URL(publicEnv.appUrl).origin;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
