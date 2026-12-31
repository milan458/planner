"use client";

import { Plot } from "./Plot";

type Bar = { value: number | null; tip: string; label?: string; on?: boolean };
type Props = {
  data: Bar[];
  label: string;
  tone?: "mint" | "plain" | "blue";
  /** Where the bars start. Left out, they start at zero. */
  from?: number;
  band?: { low: number; high: number } | null;
  className?: string;
};

const tones = {
  mint: "rounded-[2px] bg-linear-to-b from-mint to-mint/25",
  plain: "rounded-md bg-white/16",
  blue: "rounded-md bg-linear-to-b from-blue to-blue/45",
};

/** Small bars. A missing day leaves an empty slot, never a zero-height bar pretending to be data. */
export function Bars({ data, label, tone = "plain", from = 0, band, className = "" }: Props) {
  const top = Math.max(from + 1e-9, ...data.map((d) => d.value ?? 0), band?.high ?? 0);
  const height = (v: number) => `${Math.max(2, ((v - from) / (top - from)) * 100)}%`;
  const gap = data.length > 40 ? "gap-0.5 max-phone:gap-px" : tone === "mint" || data.length > 20 ? "gap-[3px]" : "gap-1.5";
  const labels = data.some((d) => d.label);

  return (
    <div className={`flex w-full flex-col gap-1.5 ${className}`}>
      <Plot className={`flex min-h-11 flex-1 items-end ${gap}`} label={label} tips={data.map((d, i) => ({ x: (i + 0.5) / data.length, text: d.tip }))}>
        {band && <div className="absolute inset-x-0 rounded bg-blue/15" style={{ bottom: height(band.low), top: `calc(100% - ${height(band.high)})` }} />}
        {data.map((d, i) => (
          <div key={i} className="relative flex h-full flex-1 items-end">
            {d.value != null && <i className={`w-full ${d.on ? "rounded-md bg-cream shadow-[0_0_16px_rgba(244,227,181,.6)]" : tones[tone]}`} style={{ height: height(d.value) }} />}
          </div>
        ))}
      </Plot>
      {labels && (
        <div aria-hidden="true" className="relative h-4 text-[11px] text-mut">
          {data.map((d, i) => d.label && (
            <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${((i + 0.5) / data.length) * 100}%` }}>
              {d.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
