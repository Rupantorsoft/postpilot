import { Icon, type IconName } from "@/components/icons";
import { toBengaliDigits } from "@/lib/time";

/** Small shared pieces for the admin pages. */

export type BadgeTone = "success" | "danger" | "accent" | "neutral";

const BADGE: Record<BadgeTone, string> = {
  success: "border-emerald-400/30 bg-emerald-400/10 text-success",
  danger: "border-rose-400/40 bg-rose-500/10 text-danger",
  accent: "border-brand-400/30 bg-brand-400/10 text-accent",
  neutral: "border-fg/15 bg-fg/5 text-fg-2",
};

export function Badge({ tone, icon, children }: { tone: BadgeTone; icon?: IconName; children: React.ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${BADGE[tone]}`}>
      {icon && <Icon name={icon} className="h-3 w-3" />}
      {children}
    </span>
  );
}

const CHIP = {
  brand: "border-brand-400/20 bg-brand-400/10 text-accent",
  iris: "border-iris-400/20 bg-iris-400/10 text-accent-2",
  emerald: "border-emerald-400/20 bg-emerald-400/10 text-success",
  rose: "border-rose-400/20 bg-rose-500/10 text-danger",
  neutral: "text-fg-3",
};
export type ChipTone = keyof typeof CHIP;

export function IconChip({ icon, tone = "neutral", small = false }: { icon: IconName; tone?: ChipTone; small?: boolean }) {
  return (
    <span className={`icon-chip ${small ? "h-8 w-8 rounded-lg" : ""} ${CHIP[tone]}`}>
      <Icon name={icon} className={small ? "h-4 w-4" : "h-5 w-5"} />
    </span>
  );
}

const RELATIVE = new Intl.RelativeTimeFormat("bn-BD", { numeric: "auto" });
const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["year", 365 * 86400],
  ["month", 30 * 86400],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];

/** "৩ দিন আগে". Show the exact time nearby or in a title. */
export function timeAgo(iso: string): string {
  const seconds = (Date.parse(iso) - Date.now()) / 1000;
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return toBengaliDigits(RELATIVE.format(Math.trunc(seconds / size), unit));
  }
  return "এইমাত্র";
}
