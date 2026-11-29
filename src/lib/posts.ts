import { z } from "zod";
import { dhakaLocalToDate } from "@/lib/time";

export const POST_STATUSES = ["draft", "approved", "scheduled", "publishing", "published", "failed", "cancelled"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

/** Statuses a user may still edit. */
export const EDITABLE_STATUSES: PostStatus[] = ["draft", "approved", "scheduled", "failed", "cancelled"];

export type PostRow = {
  id: string;
  workspace_id: string;
  social_account_id: string | null;
  caption: string;
  first_comment: string | null;
  media: Array<{ path: string; type: "image"; mime?: string }>;
  status: PostStatus;
  scheduled_at: string | null;
  published_at: string | null;
  fb_post_id: string | null;
  attempts: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
};

export const POST_COLUMNS =
  "id, workspace_id, social_account_id, caption, first_comment, media, status, scheduled_at, published_at, fb_post_id, attempts, last_error, created_at, updated_at";

export const CAPTION_MAX = 5000;
export const COMMENT_MAX = 2000;

const mediaPath = z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|gif)$/i, "ছবির ফাইলটি সঠিক নয়।");

/** Validates the composer form. Returns Bangla error messages. */
export const composerSchema = z
  .object({
    id: z.string().uuid().optional(),
    intent: z.enum(["draft", "schedule"]),
    socialAccountId: z.string().uuid("একটি Facebook পেজ বেছে নিন।").optional(),
    caption: z.string().trim().max(CAPTION_MAX, `ক্যাপশন সর্বোচ্চ ${CAPTION_MAX} অক্ষরের হতে পারে।`),
    firstComment: z.string().trim().max(COMMENT_MAX, `প্রথম কমেন্ট সর্বোচ্চ ${COMMENT_MAX} অক্ষরের হতে পারে।`).optional(),
    mediaPath: mediaPath.optional(),
    mediaMime: z.string().optional(),
    publishNow: z.boolean().default(false),
    scheduledLocal: z.string().optional(), // "YYYY-MM-DDTHH:mm" in Asia/Dhaka
  })
  .superRefine((v, ctx) => {
    if (!v.caption && !v.mediaPath) {
      ctx.addIssue({ code: "custom", path: ["caption"], message: "ক্যাপশন লিখুন অথবা একটি ছবি যোগ করুন।" });
    }
    if (v.intent === "schedule") {
      if (!v.socialAccountId) ctx.addIssue({ code: "custom", path: ["socialAccountId"], message: "একটি Facebook পেজ বেছে নিন।" });
      if (!v.publishNow) {
        const when = v.scheduledLocal ? dhakaLocalToDate(v.scheduledLocal) : null;
        if (!when) ctx.addIssue({ code: "custom", path: ["scheduledLocal"], message: "পোস্টের তারিখ ও সময় দিন।" });
        else if (when.getTime() < Date.now() - 60_000)
          ctx.addIssue({ code: "custom", path: ["scheduledLocal"], message: "সময়টি পেরিয়ে গেছে। ভবিষ্যতের একটি সময় বেছে নিন।" });
      }
    }
  });

export type ComposerInput = z.input<typeof composerSchema>;
