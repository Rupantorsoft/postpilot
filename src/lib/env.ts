import { z } from "zod";

/**
 * Public env values are inlined at build time, so they must be referenced
 * with their full literal names (process.env.NEXT_PUBLIC_...).
 */
export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://byekvckxvsqsxpsiefzl.supabase.co",
  supabasePublishableKey:
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_VwRu4JqHhKPxVYHYRCfQpA_146IWT-e",
  appUrl: (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000/postpilot").replace(/\/$/, ""),
  /**
   * Where people log in. Production uses the page on the marketing site; a
   * value starting with "/" (e.g. "/login" in local dev and e2e) keeps the
   * in-app login form, because the marketing page always hands the session to
   * the production callback.
   */
  loginUrl: process.env.NEXT_PUBLIC_LOGIN_URL || "https://rupantorsoft.com/saas/postpilot/login/",
};

export const SIGNUP_URL = "https://rupantorsoft.com/saas/postpilot/signup";

const serverSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1, "SUPABASE_SECRET_KEY is not set"),
  META_APP_ID: z.string().min(1, "META_APP_ID is not set"),
  META_APP_SECRET: z.string().min(1, "META_APP_SECRET is not set"),
  META_GRAPH_VERSION: z.string().regex(/^v\d+\.\d+$/, "META_GRAPH_VERSION must look like v23.0").default("v23.0"),
  META_GRAPH_BASE_URL: z.string().url().default("https://graph.facebook.com"),
  META_OAUTH_DIALOG_BASE_URL: z.string().url().default("https://www.facebook.com"),
  TOKEN_ENCRYPTION_KEY: z.string().min(1, "TOKEN_ENCRYPTION_KEY is not set"),
  CRON_SECRET: z.string().min(16, "CRON_SECRET must be at least 16 characters").optional(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

/** Reads one server-only variable, failing loudly when it is missing. */
export function serverEnv<K extends keyof ServerEnv>(key: K): ServerEnv[K] {
  const shape = serverSchema.shape[key];
  const parsed = shape.safeParse(process.env[key] === "" ? undefined : process.env[key]);
  if (!parsed.success) {
    throw new Error(`Invalid server env ${key}: ${parsed.error.issues[0]?.message ?? "invalid"}`);
  }
  return parsed.data as ServerEnv[K];
}
