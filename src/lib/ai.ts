import "server-only";

import { getAdminSupabase } from "@/lib/supabase/admin";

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
