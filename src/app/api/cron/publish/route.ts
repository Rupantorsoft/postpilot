import { NextResponse, type NextRequest } from "next/server";
import { runPublisher } from "@/lib/publisher/core";
import { createPublisherDeps } from "@/lib/publisher/server";
import { isPublisherCaller } from "@/lib/publisher/trigger-key";

export const maxDuration = 120;

/** Called every minute (Supabase pg_cron in production) → publish due, user-scheduled posts. */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET && process.env.CRON_SECRET.length >= 16 ? process.env.CRON_SECRET : undefined;
  if (!(await isPublisherCaller(request.headers.get("authorization") ?? "", cronSecret))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const result = await runPublisher(createPublisherDeps(), { limit: 10 });
  return NextResponse.json(result);
}
