/**
 * Small, dependency-free SVG charts for the dashboard. Server components:
 * no client JavaScript. Colours come from CSS variables so they follow the
 * design tokens in globals.css.
 */
import { toBengaliDigits } from "@/lib/time";

const TONES = {
  brand: { stroke: "var(--color-brand-400)", fill: "34,205,240" },
  iris: { stroke: "var(--color-iris-400)", fill: "139,123,255" },
  emerald: { stroke: "var(--color-emerald-400)", fill: "52,211,153" },
  rose: { stroke: "var(--color-rose-400)", fill: "251,113,133" },
} as const;
export type Tone = keyof typeof TONES;

/** Mini bar chart: one bar per day. Days with 0 show a faint stub so the rhythm stays readable. */
export function Sparkline({ values, tone = "brand", label }: { values: number[]; tone?: Tone; label: string }) {
  const w = 112;
  const h = 36;
  const max = Math.max(1, ...values);
  const slot = w / values.length;
  const bw = Math.max(2, slot * 0.55);
  const t = TONES[tone];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-9 w-28" role="img" aria-label={label}>
      {values.map((v, i) => {
        const bh = v > 0 ? Math.max(4, (v / max) * (h - 2)) : 2;
        return (
          <rect
            key={i}
            x={i * slot + (slot - bw) / 2}
            y={h - bh}
            width={bw}
            height={bh}
            rx={Math.min(2, bw / 2)}
            fill={v > 0 ? t.stroke : "color-mix(in oklab, var(--color-fg) 8%, transparent)"}
            opacity={v > 0 ? 0.55 + 0.45 * (v / max) : 1}
          />
        );
      })}
    </svg>
  );
}

export type Series = { label: string; tone: Tone; values: number[] };

/** Grouped daily bar chart with gridlines and x labels. `labels` has one entry per value; empty strings are skipped. */
export function BarChart({ series, labels, title }: { series: Series[]; labels: string[]; title: string }) {
  const w = 640;
  const h = 220;
  const pad = { l: 28, r: 6, t: 10, b: 26 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const rawMax = Math.max(0, ...series.flatMap((s) => s.values));
  const top = Math.max(4, Math.ceil(rawMax / 4) * 4);
  const n = labels.length;
  const slot = plotW / n;
  const groupW = slot * 0.7;
  const bw = groupW / series.length - 1;
  const y = (v: number) => pad.t + plotH - (v / top) * plotH;
  const ticks = [0, top / 4, top / 2, (top * 3) / 4, top];

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-56 w-full" role="img" aria-label={title}>
      <defs>
        {series.map((s) => (
          <linearGradient key={s.tone} id={`bar-${s.tone}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={TONES[s.tone].stroke} />
            <stop offset="1" stopColor={`rgba(${TONES[s.tone].fill},0.35)`} />
          </linearGradient>
        ))}
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke="color-mix(in oklab, var(--color-fg) 6%, transparent)" strokeDasharray={t === 0 ? undefined : "3 5"} />
          <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-fg-4 text-[11px]">
            {toBengaliDigits(Math.round(t))}
          </text>
        </g>
      ))}
      {labels.map((l, i) =>
        l ? (
          <text key={i} x={pad.l + i * slot + slot / 2} y={h - 6} textAnchor="middle" className="fill-fg-4 text-[11px]">
            {l}
          </text>
        ) : null,
      )}
      {labels.map((_, i) =>
        series.map((s, k) => {
          const v = s.values[i] ?? 0;
          if (v <= 0) return null;
          const x = pad.l + i * slot + (slot - groupW) / 2 + k * (bw + 1);
          return <rect key={`${i}-${k}`} x={x} y={y(v)} width={bw} height={pad.t + plotH - y(v)} rx={Math.min(3, bw / 2)} fill={`url(#bar-${s.tone})`} />;
        }),
      )}
    </svg>
  );
}

export type Slice = { label: string; value: number; color: string };

export function Donut({ slices, centerValue, centerLabel }: { slices: Slice[]; centerValue: string; centerLabel: string }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  const total = slices.reduce((a, s) => a + s.value, 0);
  const gap = total > 0 && slices.filter((s) => s.value > 0).length > 1 ? 4 : 0;
  let offset = 0;
  return (
    <div className="relative mx-auto h-44 w-44 shrink-0">
      <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="90" cy="90" r={r} fill="none" stroke="color-mix(in oklab, var(--color-fg) 6%, transparent)" strokeWidth="16" />
        {total > 0 &&
          slices
            .filter((s) => s.value > 0)
            .map((s) => {
              const len = (s.value / total) * c;
              const el = (
                <circle
                  key={s.label}
                  cx="90"
                  cy="90"
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="16"
                  strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
                  strokeDashoffset={-offset}
                  strokeLinecap="butt"
                />
              );
              offset += len;
              return el;
            })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-3xl font-bold text-fg">{centerValue}</span>
        <span className="text-xs text-fg-4">{centerLabel}</span>
      </div>
    </div>
  );
}
