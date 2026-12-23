import { z } from "zod";

/** A post the assistant put on the canvas. `time` is "YYYY-MM-DDTHH:mm" in Asia/Dhaka. */
export const draftInputSchema = z.object({
  posts: z
    .array(
      z.object({
        caption: z.string().trim().min(1).max(5000),
        page: z.string().max(200).optional(),
        time: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
          .optional(),
      }),
    )
    .min(1)
    .max(10),
});
export type DraftInput = z.infer<typeof draftInputSchema>["posts"][number];

/** Lines streamed from /api/studio/chat (NDJSON). */
export type StudioEvent =
  | { type: "text"; text: string }
  | { type: "drafts"; drafts: DraftInput[] }
  | { type: "done"; history: unknown[] }
  | { type: "usage"; used: number; limit: number; remaining: number }
  | { type: "error"; message: string };

/** The SDK stores every streamed chunk as its own history item, so historyBytes is the real limit. */
export const STUDIO_LIMITS = { messageChars: 4000, historyItems: 4000, historyBytes: 400_000 } as const;
