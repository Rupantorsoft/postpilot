import "server-only";

import { allowanceWindow, type PaidPeriod } from "@/lib/billing/plans";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { addDaysToKey, dhakaDayKey, dhakaLocalToDate } from "@/lib/time";

/** Gemini model for the studio: Google's fastest stable Flash model. */
export const STUDIO_MODEL = "gemini-3.5-flash-lite";

/** GEMINI_API_KEY is the standard name; Google_AI_Studio_API_KEY is accepted too. */
export function geminiApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY || process.env.Google_AI_Studio_API_KEY || undefined;
}

export type TokenUsage = { input: number; output: number; thinking: number; total: number };
export const emptyUsage = (): TokenUsage => ({ input: 0, output: 0, thinking: 0, total: 0 });

/** Records one AI request. Never throws: metering must not break the chat. */
export async function recordAiUsage(entry: { workspaceId: string; userId: string; model: string; usage: TokenUsage; feature?: string }) {
  if (entry.usage.total === 0) return;
  const { error } = await getAdminSupabase().from("ai_usage_events").insert({
    workspace_id: entry.workspaceId,
    user_id: entry.userId,
    feature: entry.feature ?? "studio_chat",
    provider: "gemini",
    model: entry.model,
    input_tokens: entry.usage.input,
    output_tokens: entry.usage.output,
    thinking_tokens: entry.usage.thinking,
    total_tokens: entry.usage.total,
  });
  if (error) console.error("ai_usage_events insert failed", error.message);
}

/** Default monthly allowance per user; a profile's ai_monthly_token_limit overrides it. */
export const DEFAULT_MONTHLY_TOKENS = Number(process.env.AI_MONTHLY_TOKEN_LIMIT) || 100_000;

/** Start of the current calendar month in Bangladesh time: when allowances last reset. */
export function monthStartDhaka(now = new Date()): Date {
  return dhakaLocalToDate(`${dhakaDayKey(now).slice(0, 7)}-01T00:00`)!;
}

export type TokenBudget = {
  /** False when usage can't be read (e.g. the migration hasn't run). Chat is blocked then, so usage is never unmetered. */
  available: boolean;
  used: number;
  limit: number;
  remaining: number;
  requests: number;
  /** The paid plan that is running, or null on the free allowance. */
  plan: string | null;
  /** When the allowance starts over: next month in Bangladesh time, or the end of the paid month (ISO). */
  resetsAt: string;
  /** Tokens per day for the last 14 Dhaka days, oldest first. */
  daily: number[];
};

/** This user's AI token allowance across all their workspaces: per BST calendar month, or per paid month on a plan. */
export async function getTokenBudget(userId: string, now = new Date()): Promise<TokenBudget> {
  const today = dhakaDayKey(now);
  const [y, m] = today.split("-").map(Number);
  const monthStart = monthStartDhaka(now);
  const next = dhakaLocalToDate(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01T00:00`)!;
  const days = Array.from({ length: 14 }, (_, i) => addDaysToKey(today, i - 13));

  const admin = getAdminSupabase();
  const [profile, payments] = await Promise.all([
    admin.from("profiles").select("ai_monthly_token_limit").eq("id", userId).maybeSingle(),
    // Only periods that can still matter: running, or ended this month.
    admin.from("postpilot_payments").select("plan_id, monthly_tokens, period_start, period_end").eq("user_id", userId).eq("status", "paid").gte("period_end", monthStart.toISOString()),
  ]);
  // Without its migration there are no plans, and everyone has the free allowance.
  if (payments.error) console.error("paid plans unavailable", payments.error.message);
  const override = profile.error ? null : (profile.data?.ai_monthly_token_limit as number | null | undefined);
  const free = typeof override === "number" ? override : DEFAULT_MONTHLY_TOKENS;
  const window = allowanceWindow((payments.data ?? []) as PaidPeriod[], free, monthStart, next, now);
  const since = new Date(Math.min(window.since.getTime(), dhakaLocalToDate(`${days[0]}T00:00`)!.getTime())).toISOString();
  const usage = await admin.from("ai_usage_events").select("created_at, total_tokens").eq("user_id", userId).gte("created_at", since).limit(20000);
  const { limit } = window;
  const rows = (usage.data ?? []) as Array<{ created_at: string; total_tokens: number }>;
  const month = rows.filter((r) => Date.parse(r.created_at) >= window.since.getTime());
  const used = month.reduce((a, r) => a + r.total_tokens, 0);
  const perDay = new Map(days.map((d) => [d, 0]));
  for (const r of rows) {
    const k = dhakaDayKey(new Date(r.created_at));
    if (perDay.has(k)) perDay.set(k, perDay.get(k)! + r.total_tokens);
  }
  if (usage.error) console.error("token budget unavailable", usage.error.message);
  return {
    available: !usage.error,
    used,
    limit,
    remaining: Math.max(0, limit - used),
    requests: month.length,
    plan: window.plan,
    resetsAt: window.resetsAt.toISOString(),
    daily: days.map((d) => perDay.get(d)!),
  };
}
