const NUM = new Intl.NumberFormat("bn-BD");
const DAY = new Intl.DateTimeFormat("bn-BD", { day: "numeric", month: "long", timeZone: "Asia/Dhaka" });

export const formatTokens = (n: number) => NUM.format(n);
export const formatReset = (iso: string) => DAY.format(new Date(iso));

/** Bar of the monthly AI token allowance: turns amber under 20% left and red when empty. */
export function TokenBar({ used, limit, className = "" }: { used: number; limit: number; className?: string }) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 100;
  const left = 100 - pct;
  const tone = left <= 0 ? "bg-rose-400" : left < 20 ? "bg-amber-400" : "bg-gradient-to-r from-brand-400 to-iris-400";
  return (
    <div
      className={`h-1.5 overflow-hidden rounded-full bg-fg/[0.07] ${className}`}
      role="meter"
      aria-label="এই মাসের AI টোকেন ব্যবহার"
      aria-valuemin={0}
      aria-valuemax={limit}
      aria-valuenow={Math.min(used, limit)}
    >
      <div className={`h-full rounded-full transition-[width] duration-500 ${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
