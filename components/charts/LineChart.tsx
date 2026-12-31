"use client";

import { gsap, useEntrance } from "@/components/motion";
import { runs, straight, type Point } from "./geometry";
import { Plot, type Tip } from "./Plot";

type Series = { name: string; color: string; values: (number | null)[]; fill?: boolean };
type Props = {
  series: Series[]; tips: Tip[]; label: string; xLabels: { x: number; text: string }[];
  min?: number; unit?: string; /** Decimals on the scale. */ digits?: number; className?: string; onPoint?: (index: number | null) => void;
};

/** Evenly spaced readings as lines on one shared scale. Gaps in the data stay gaps. */
export function LineChart({ series, tips, label, xLabels, min, unit = "", digits = 0, className = "", onPoint }: Props) {
  const all = series.flatMap((s) => s.values).filter((v): v is number => v != null);
  const [dataLow, dataHigh] = all.length ? [Math.min(...all), Math.max(...all)] : [0, 1];
  const span = Math.max(dataHigh - dataLow, 10 ** -digits);
  const lo = min ?? dataLow - span * 0.15;
  const hi = dataHigh + span * 0.15;
  const y = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100;
  const marks = [0.15, 0.5, 0.85].map((f) => ({ top: f * 100, text: (hi - f * (hi - lo)).toFixed(digits) }));

  const ref = useEntrance<HTMLDivElement>(() => {
    gsap.from("[data-line]", { strokeDasharray: "1 1", strokeDashoffset: 1, duration: 1.6, ease: "power2.out", delay: 0.5 });
  });

  return (
    <div ref={ref} className={`relative min-h-[150px] flex-1 text-[11px] text-mut ${className}`}>
      {marks.map((m) => (
        <span key={m.top} aria-hidden="true" className="absolute left-0 -translate-y-1/2" style={{ top: `calc((100% - 20px) * ${m.top / 100})` }}>
          {m.text}
          {unit}
        </span>
      ))}
      <Plot className="absolute! inset-0 bottom-5 left-9" tips={tips} label={label} onPoint={onPoint}>
        <svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full fill-none">
          <path d={marks.map((m) => `M0 ${m.top}H400`).join("")} stroke="rgba(255,255,255,.07)" vectorEffect="non-scaling-stroke" />
          {series.map((s) =>
            runs(s.values).map(({ at, items }) => {
              const points = items.map((v, i): Point => [((at + i) / Math.max(1, s.values.length - 1)) * 400, y(v)]);
              const line = straight(points);
              return (
                <g key={`${s.name}-${at}`}>
                  {s.fill && <path d={`${line}L${points.at(-1)![0]} 100L${points[0]![0]} 100Z`} fill={s.color} opacity=".16" />}
                  <path data-line d={line} pathLength="1" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </g>
              );
            }),
          )}
        </svg>
      </Plot>
      <div aria-hidden="true" className="absolute right-0 bottom-0 left-9 h-4">
        {xLabels.map((l) => (
          <span key={l.x} className="absolute whitespace-nowrap" style={{ left: `${l.x * 100}%`, transform: `translateX(-${l.x * 100}%)` }}>
            {l.text}
          </span>
        ))}
      </div>
    </div>
  );
}
