import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/lib/env";
import { runPublisher } from "@/lib/publisher/core";
import { createPublisherDeps } from "@/lib/publisher/server";

export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${serverEnv("CRON_SECRET")}`;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Vercel Cron (every minute) → publish due, user-scheduled posts. */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const result = await runPublisher(createPublisherDeps(), { limit: 10 });
  return NextResponse.json(result);
}
