import { addDaysToKey, dhakaDayKey, weekdayOfKey } from "@/lib/time";

/** Bangladeshi weeks start on Saturday. */
export const WEEK_START = 6;

export function startOfWeekKey(dayKey: string): string {
  const offset = (weekdayOfKey(dayKey) - WEEK_START + 7) % 7;
  return addDaysToKey(dayKey, -offset);
}

/** 6x7 grid of day keys covering the month of `dayKey`. */
export function monthGrid(dayKey: string): string[] {
  const first = `${dayKey.slice(0, 7)}-01`;
  const start = startOfWeekKey(first);
  return Array.from({ length: 42 }, (_, i) => addDaysToKey(start, i));
}

export function weekDays(dayKey: string): string[] {
  const start = startOfWeekKey(dayKey);
  return Array.from({ length: 7 }, (_, i) => addDaysToKey(start, i));
}

export function shiftMonth(dayKey: string, delta: number): string {
  const [y, m] = dayKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 10);
}

export function todayKey(now = new Date()): string {
  return dhakaDayKey(now);
}

export function isDayKey(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
}
