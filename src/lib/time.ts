/**
 * Bangladesh Standard Time helpers. BST is UTC+06:00 all year (no DST),
 * so conversions are a fixed offset; display uses Intl with Asia/Dhaka.
 */
export const DHAKA_TZ = "Asia/Dhaka";
const OFFSET_MS = 6 * 60 * 60 * 1000;

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBengaliDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

/** "2026-12-01T14:30" (wall-clock in Dhaka) -> Date (UTC instant). */
export function dhakaLocalToDate(local: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const utc = Date.UTC(y, mo - 1, d, h, mi) - OFFSET_MS;
  const date = new Date(utc);
  // Reject overflowed dates such as 2026-02-31.
  const back = dateToDhakaLocal(date);
  return back === local ? date : null;
}

/** Date -> "YYYY-MM-DDTHH:mm" wall-clock in Dhaka (value for <input type=datetime-local>). */
export function dateToDhakaLocal(date: Date): string {
  const shifted = new Date(date.getTime() + OFFSET_MS);
  return shifted.toISOString().slice(0, 16);
}

/** Date -> "YYYY-MM-DD" day key in Dhaka. */
export function dhakaDayKey(date: Date): string {
  return dateToDhakaLocal(date).slice(0, 10);
}

/** Midnight Dhaka of the given day key, as a UTC Date. */
export function dhakaDayStart(dayKey: string): Date {
  const d = dhakaLocalToDate(`${dayKey}T00:00`);
  if (!d) throw new Error(`Invalid day key ${dayKey}`);
  return d;
}

export function addDaysToKey(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Day of week (0 = Sunday) for a Dhaka day key. */
export function weekdayOfKey(dayKey: string): number {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

const dateTimeFmt = new Intl.DateTimeFormat("bn-BD", {
  timeZone: DHAKA_TZ,
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const dateFmt = new Intl.DateTimeFormat("bn-BD", { timeZone: DHAKA_TZ, day: "numeric", month: "long", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("bn-BD", { timeZone: DHAKA_TZ, hour: "numeric", minute: "2-digit" });
const monthFmt = new Intl.DateTimeFormat("bn-BD", { timeZone: "UTC", month: "long", year: "numeric" });

/** e.g. "১ ডিসেম্বর, ২০২৬, ২:৩০ PM BST" — always Bengali digits. */
export function formatBst(date: Date | string): string {
  return `${toBengaliDigits(dateTimeFmt.format(new Date(date)))} BST`;
}
export function formatBstDate(date: Date | string): string {
  return toBengaliDigits(dateFmt.format(new Date(date)));
}
export function formatBstTime(date: Date | string): string {
  return toBengaliDigits(timeFmt.format(new Date(date)));
}
/** "ডিসেম্বর ২০২৬" for a "YYYY-MM" key. */
export function formatMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  return toBengaliDigits(monthFmt.format(new Date(Date.UTC(y, m - 1, 1))));
}

export const BN_WEEKDAYS_SHORT = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"];
export const BN_WEEKDAYS_LONG = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];
