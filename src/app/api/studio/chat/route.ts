import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { listPages } from "@/lib/data/pages";
import { requireWorkspace } from "@/lib/data/session";
import { STUDIO_LIMITS, draftInputSchema, type StudioEvent } from "@/lib/studio";
import { getServerSupabase } from "@/lib/supabase/server";
import { formatBst } from "@/lib/time";

export const runtime = "nodejs";
export const maxDuration = 120;

type MessageParam = Anthropic.Beta.BetaMessageParam;

const bodySchema = z.object({
  text: z.string().trim().min(1).max(STUDIO_LIMITS.messageChars),
  // Earlier turns exactly as this route returned them (thinking blocks included, never edited).
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.unknown() })).max(STUDIO_LIMITS.historyItems),
});

const TOOL: Anthropic.Beta.BetaTool = {
  name: "add_post_drafts",
  description:
    "Place one or more ready-to-publish Facebook post drafts on the user's canvas, where they can edit, save and schedule them. Use this whenever you write posts; do not paste full posts into your chat reply.",
  eager_input_streaming: true,
  input_schema: {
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
          additionalProperties: false,
        },
      },
    },
    required: ["posts"],
    additionalProperties: false,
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
- For multi-day campaigns, give each post a time on a sensible local posting hour (for example 13:00 or 20:30), starting from tomorrow unless asked otherwise.
- Posts are saved as drafts for the user to review; nothing is published without them.`;
}

function line(event: StudioEvent) {
  return new TextEncoder().encode(JSON.stringify(event) + "\n");
}

export async function POST(request: Request) {
  const supabase = await getServerSupabase();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: "not_configured" }, { status: 503 });

  const raw = await request.text();
  if (raw.length > STUDIO_LIMITS.historyBytes) return Response.json({ error: "too_large" }, { status: 413 });
  let json: unknown = null;
  try {
    json = JSON.parse(raw);
  } catch {}
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });

  const workspace = await requireWorkspace();
  const pages = await listPages(workspace.id);
  const messages: MessageParam[] = [...(parsed.data.history as MessageParam[]), { role: "user", content: parsed.data.text }];
  const system = systemPrompt(workspace.name, pages.map((p) => p.page_name), new Date());
  const client = new Anthropic();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: StudioEvent) => controller.enqueue(line(e));
      try {
        // At most two rounds: write + place drafts, then a short confirmation.
        for (let round = 0; round < 2; round++) {
          const s = client.beta.messages.stream(
            {
              model: "claude-opus-5-5",
              max_tokens: 16000,
              betas: ["server-side-fallback-2026-07-01"],
              fallbacks: "default",
              output_config: { effort: "low" },
              system,
              tools: [TOOL],
              messages,
            },
            { signal: request.signal },
          );
          for await (const event of s) {
            if (event.type === "content_block_delta" && event.delta.type === "text_delta") send({ type: "text", text: event.delta.text });
          }
          const message = await s.finalMessage();
          messages.push({ role: "assistant", content: message.content });

          if (message.stop_reason === "refusal") {
            send({ type: "error", message: "এই অনুরোধে সাহায্য করা যাচ্ছে না। অন্যভাবে লিখে দেখুন।" });
            break;
          }
          const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
          if (toolUses.length === 0) break;

          const results: Anthropic.Beta.BetaToolResultBlockParam[] = toolUses.map((use) => {
            // Eager input streaming skips server-side validation, so check it here.
            const input = draftInputSchema.safeParse(use.input);
            const truncated = message.stop_reason === "max_tokens";
            if (!input.success || truncated) {
              return { type: "tool_result", tool_use_id: use.id, is_error: true, content: JSON.stringify({ INVALID_JSON: JSON.stringify(use.input).slice(0, 2000) }) };
            }
            send({ type: "drafts", drafts: input.data.posts });
            return { type: "tool_result", tool_use_id: use.id, content: `Added ${input.data.posts.length} draft(s) to the canvas.` };
          });
          messages.push({ role: "user", content: results });
        }
        send({ type: "done", history: messages });
      } catch (err) {
        if (request.signal.aborted) {
          controller.close();
          return;
        }
        let message = "AI এখন উত্তর দিতে পারছে না। একটু পরে আবার চেষ্টা করুন।";
        if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) message = "AI কনফিগারেশনে সমস্যা আছে। অ্যাডমিনকে জানান।";
        else if (err instanceof Anthropic.RateLimitError) message = "এই মুহূর্তে অনেক অনুরোধ আসছে। কয়েক সেকেন্ড পরে আবার পাঠান।";
        else if (err instanceof Anthropic.BadRequestError) message = "চ্যাটটি অনেক লম্বা হয়ে গেছে। “নতুন চ্যাট” শুরু করুন।";
        else console.error("studio chat failed", err);
        send({ type: "error", message });
      }
      controller.close();
    },
  });

  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
