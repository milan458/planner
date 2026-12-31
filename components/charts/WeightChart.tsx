"use client";

import { straight, type Point } from "./geometry";
import { Plot, type Tip } from "./Plot";

type Reading = { /** 0 at the left edge, 1 at the right. */ x: number; value: number; /** Too long since the one before to join them. */ apart: boolean; tip: string };
type Props = { readings: Reading[]; label: string; xLabels: { x: number; text: string }[]; className?: string };

/** Single readings on their own days: a dot for each, joined while they are close together. */
export function WeightChart({ readings, label, xLabels, className = "" }: Props) {
  const values = readings.map((r) => r.value);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  // At least 4 units from bottom to top, so everyday ups and downs stay small.
  const pad = Math.max((4 - (high - low)) / 2, (high - low) * 0.15);
  const [lo, hi] = [low - pad, high + pad];
  const y = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100;
  const lines: Point[][] = [];
  for (const r of readings) {
    if (r.apart || !lines.length) lines.push([]);
    lines.at(-1)!.push([r.x * 400, y(r.value)]);
  }
  const tips: Tip[] = readings.map((r) => ({ x: r.x, text: r.tip }));
  return (
    <div className={`relative min-h-[170px] flex-1 text-[11px] text-mut ${className}`}>
      {[0.12, 0.5, 0.88].map((f) => (
        <span key={f} aria-hidden="true" className="absolute left-0 -translate-y-1/2" style={{ top: `calc((100% - 20px) * ${f})` }}>
          {(hi - f * (hi - lo)).toFixed(1)}
        </span>
      ))}
      <Plot className="absolute! inset-0 bottom-5 left-11" tips={tips} label={label}>
        <svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible fill-none">
          <path d="M0 12H400M0 50H400M0 88H400" stroke="rgba(255,255,255,.07)" vectorEffect="non-scaling-stroke" />
          {lines.map((l) => (
            <path key={l[0]![0]} d={straight(l)} stroke="var(--mint)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        {readings.map((r) => (
          <i key={r.x} aria-hidden="true" className="absolute size-2 -translate-1/2 rounded-full bg-mint ring-2 ring-[#0b0f18]" style={{ left: `${r.x * 100}%`, top: `${y(r.value)}%` }} />
        ))}
      </Plot>
      <div aria-hidden="true" className="absolute right-0 bottom-0 left-11 h-4">
        {xLabels.map((l) => (
          <span key={l.x} className="absolute whitespace-nowrap" style={{ left: `${l.x * 100}%`, transform: `translateX(-${l.x * 100}%)` }}>
            {l.text}
          </span>
        ))}
      </div>
    </div>
  );
}
