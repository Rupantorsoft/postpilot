import { ApiError, FunctionCallingConfigMode, GoogleGenAI, ThinkingLevel, type Content, type FunctionCall, type FunctionDeclaration, type GenerateContentConfig, type Part } from "@google/genai";
import { z } from "zod";
import { STUDIO_MODEL, emptyUsage, geminiApiKey, getTokenBudget, recordAiUsage, type TokenUsage } from "@/lib/ai";
import { listPages } from "@/lib/data/pages";
import { requireWorkspace } from "@/lib/data/session";
import { STUDIO_LIMITS, draftInputSchema, type StudioEvent } from "@/lib/studio";
import { getServerSupabase } from "@/lib/supabase/server";
import { formatBst } from "@/lib/time";

export const runtime = "nodejs";
export const maxDuration = 120;

const bodySchema = z.object({
  text: z.string().trim().min(1).max(STUDIO_LIMITS.messageChars),
  // Earlier turns exactly as this route returned them (thought signatures included, never edited).
  history: z.array(z.object({ role: z.enum(["user", "model"]), parts: z.array(z.unknown()) })).max(STUDIO_LIMITS.historyItems),
});

/** Rounds per message: each can add up to 10 posts, and the last one may only answer in text. */
const MAX_ROUNDS = 5;

const ADD_DRAFTS: FunctionDeclaration = {
  name: "add_post_drafts",
  description:
    "Place one or more ready-to-publish Facebook post drafts on the user's canvas, where they can edit, save and schedule them. Use this whenever you write posts; do not paste full posts into your chat reply.",
  parametersJsonSchema: {
    type: "object",
    properties: {
      posts: {
        type: "array",
        minItems: 1,
        maxItems: 10,
        items: {
          type: "object",
          properties: {
            caption: { type: "string", description: "The full post text, ready to publish, including emojis and hashtags if suitable." },
            page: { type: "string", description: "Exact name of the connected Facebook Page this post is for, if the user has more than one." },
            time: { type: "string", description: "Suggested publish time in Bangladesh time, format YYYY-MM-DDTHH:mm. Only when the user asked for a schedule or a campaign over several days." },
          },
          required: ["caption"],
        },
      },
    },
    required: ["posts"],
  },
};

function systemPrompt(workspace: string, pages: string[], now: Date) {
  return `You are Post Pilot's writing assistant for small Bangladeshi businesses that sell through Facebook Pages.

Workspace: ${workspace}
Connected Facebook Pages: ${pages.length ? pages.join(", ") : "none yet"}
Current time in Bangladesh: ${formatBst(now.toISOString())}

How to work:
- Reply in the language the user writes in (Bangla, Banglish or English). Keep chat replies short and warm: one to three sentences.
- When the user wants posts, write them and put them on the canvas with the add_post_drafts tool, then say briefly what you added. Never paste the full posts into the chat.
- Write the way successful Bangladeshi Facebook sellers write: clear offer, price in ৳ if given, a simple call to action (inbox/comment/call), tasteful emojis, a few relevant hashtags. No exaggerated or false claims.
- Do not invent prices, phone numbers, addresses or discounts. If something important is missing, write the post with a clear placeholder like [দাম] or ask one short question.
- Facebook shows plain text: never use Markdown (no **bold**, no # headings, no bullet syntax). Use emojis and line breaks for structure.
- One add_post_drafts call holds at most 10 posts. For more, call it again until every post is on the canvas.
- When the user asks for posts over several days ("next 7 days", "3-day offer"), write one different post per day unless they say otherwise.
- Give scheduled posts a time in the future on a sensible local posting hour (for example 13:00 or 20:30), starting from tomorrow unless asked otherwise.
- Posts are saved as drafts for the user to review; nothing is published without them.`;
}

const encoder = new TextEncoder();
const line = (event: StudioEvent) => encoder.encode(JSON.stringify(event) + "\n");

export async function POST(request: Request) {
  const supabase = await getServerSupabase();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return Response.json({ error: "unauthorized" }, { status: 401 });
  const apiKey = geminiApiKey();
  if (!apiKey) return Response.json({ error: "not_configured" }, { status: 503 });

  const raw = await request.text();
  if (raw.length > STUDIO_LIMITS.historyBytes) return Response.json({ error: "too_large" }, { status: 413 });
  let json: unknown = null;
  try {
    json = JSON.parse(raw);
  } catch {}
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });

  const [workspace, budget] = await Promise.all([requireWorkspace(), getTokenBudget(userId)]);
  // Never run unmetered: if usage can't be read, or the allowance is used up, stop here.
  if (!budget.available) return Response.json({ error: "metering_unavailable" }, { status: 503 });
  if (budget.remaining <= 0) return Response.json({ error: "quota", ...budget }, { status: 402 });
  const pages = await listPages(workspace.id);
  const ai = new GoogleGenAI({ apiKey });
  // The chat helper keeps model turns (and their thought signatures) exactly as received.
  const config: GenerateContentConfig = {
    systemInstruction: systemPrompt(workspace.name, pages.map((p) => p.page_name), new Date()),
    tools: [{ functionDeclarations: [ADD_DRAFTS] }],
    thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
    abortSignal: request.signal,
  };
  const chat = ai.chats.create({ model: STUDIO_MODEL, history: parsed.data.history as Content[], config });

  const usage: TokenUsage = emptyUsage();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: StudioEvent) => {
        try {
          controller.enqueue(line(e));
        } catch {} // the user pressed stop or left; the reply is still metered below
      };
      try {
        let message: string | Part[] = parsed.data.text;
        for (let round = 0; round < MAX_ROUNDS; round++) {
          // The last round can't call the function: a call left without a response makes Gemini reject the next message.
          const last = round === MAX_ROUNDS - 1 || (round > 0 && usage.total >= budget.remaining);
          const res = await chat.sendMessageStream({
            message,
            config: last ? { ...config, toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.NONE } } } : config,
          });
          const calls: FunctionCall[] = [];
          // Usage is cumulative within one response. Counted per chunk, so a stopped or failed reply is still metered.
          const before = { ...usage };
          let blocked = false;
          for await (const chunk of res) {
            for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
              if (part.text && !part.thought) send({ type: "text", text: part.text });
            }
            calls.push(...(chunk.functionCalls ?? []));
            const u = chunk.usageMetadata;
            if (u) {
              usage.input = before.input + (u.promptTokenCount ?? 0);
              usage.output = before.output + (u.candidatesTokenCount ?? 0);
              usage.thinking = before.thinking + (u.thoughtsTokenCount ?? 0);
              usage.total = before.total + (u.totalTokenCount ?? 0);
            }
            const reason = chunk.candidates?.[0]?.finishReason;
            if (chunk.promptFeedback?.blockReason || reason === "SAFETY" || reason === "PROHIBITED_CONTENT" || reason === "BLOCKLIST") blocked = true;
          }
          if (blocked) {
            send({ type: "error", message: "এই অনুরোধে সাহায্য করা যাচ্ছে না। অন্যভাবে লিখে দেখুন।" });
            break;
          }
          if (calls.length === 0) break;

          message = calls.map((call) => {
            const input = call.name === "add_post_drafts" ? draftInputSchema.safeParse(call.args) : null;
            if (!input?.success) {
              return { functionResponse: { id: call.id, name: call.name ?? "unknown", response: { error: "Invalid arguments. Each post needs a non-empty caption; time must be YYYY-MM-DDTHH:mm." } } };
            }
            // Facebook does not render Markdown; drop stray bold markers.
            send({ type: "drafts", drafts: input.data.posts.map((d) => ({ ...d, caption: d.caption.replace(/\*\*([\s\S]+?)\*\*/g, "$1") })) });
            return { functionResponse: { id: call.id, name: call.name!, response: { result: `Added ${input.data.posts.length} draft(s) to the canvas.` } } };
          });
        }
        send({ type: "done", history: chat.getHistory() });
      } catch (err) {
        let message = "AI এখন উত্তর দিতে পারছে না। একটু পরে আবার চেষ্টা করুন।";
        if (err instanceof ApiError) {
          if (err.status === 401 || err.status === 403 || (err.status === 400 && /api key/i.test(err.message))) message = "AI কনফিগারেশনে সমস্যা আছে (API key)। অ্যাডমিনকে জানান।";
          else if (err.status === 429) message = "এই মুহূর্তে অনেক অনুরোধ আসছে। কয়েক সেকেন্ড পরে আবার পাঠান।";
          else if (err.status === 400) message = "চ্যাটটি চালানো যাচ্ছে না। “নতুন চ্যাট” শুরু করুন।";
        }
        if (!request.signal.aborted) console.error("studio chat failed", err instanceof ApiError ? `${err.status} ${err.message}` : err);
        send({ type: "error", message });
      }
      await recordAiUsage({ workspaceId: workspace.id, userId, model: STUDIO_MODEL, usage });
      const used = budget.used + usage.total;
      send({ type: "usage", used, limit: budget.limit, remaining: Math.max(0, budget.limit - used) });
      try {
        controller.close();
      } catch {} // already cancelled by the reader
    },
  });

  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
