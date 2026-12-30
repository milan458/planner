"use client";

import { gsap, useEntrance } from "@/components/motion";
import { clock } from "@/lib/date";
import { smooth, type Point } from "./geometry";
import { Plot } from "./Plot";

const FROM = 6;
const SPAN = 16;
const x = (hour: number) => (hour - FROM) / SPAN;
const y = (value: number) => 1 - (value - 15) / 80;
const at = (hour: number, value: number): Point => [x(hour) * 800, y(value) * 280];
const pc = (n: number) => `${n * 100}%`;

type Props = { values: number[]; now: number; windDown: number };

/** Energy from 6 AM to 10 PM: solid up to now, dashed for the forecast. */
export function EnergyChart({ values, now, windDown }: Props) {
  const valueAt = (hour: number) => {
    const i = Math.max(0, Math.min(values.length - 2, Math.floor(hour - FROM)));
    return values[i]! + (values[i + 1]! - values[i]!) * (hour - FROM - i);
  };
  const seen = Math.min(FROM + SPAN, Math.max(FROM, now));
  const here = at(seen, valueAt(seen));
  const hours = values.map((v, i) => ({ hour: FROM + i, v }));
  const past = smooth([...hours.filter((h) => h.hour < seen).map((h) => at(h.hour, h.v)), here]);
  const future = smooth([here, ...hours.filter((h) => h.hour > seen).map((h) => at(h.hour, h.v))]);
  const peak = hours.filter((h) => h.hour <= seen).reduce((a, b) => (b.v > a.v ? b : a), hours[0]!);
  const climbing = valueAt(seen) > peak.v;
  const tips = Array.from({ length: SPAN * 4 + 1 }, (_, i) => {
    const hour = FROM + i / 4;
    return { x: x(hour), text: `${clock(hour)}  ·  ${Math.round(valueAt(hour))}${hour > now ? " forecast" : ""}` };
  });

  const ref = useEntrance<HTMLDivElement>(() => {
    gsap.from("[data-line]", { strokeDasharray: "1 1", strokeDashoffset: 1, duration: 1.8, ease: "power2.out", delay: 0.5 });
    gsap.from("[data-late]", { opacity: 0, duration: 0.8, delay: 1.6, stagger: 0.08 });
  });

  return (
    <div ref={ref} className="relative mt-1 min-h-[230px] flex-1 text-[11px] text-mut">
      {[["High", 0.2], ["Steady", 0.5], ["Low", 0.8]].map(([name, top]) => (
        <span key={name} className="absolute left-0 -translate-y-1/2" style={{ top: pc(top as number) }}>
          {name}
        </span>
      ))}
      <Plot
        className="absolute! inset-0 left-[52px]"
        tips={tips}
        label={`Energy from 6 AM to 10 PM, an estimate. ${climbing ? "Still rising." : `Highest so far is ${Math.round(peak.v)} at ${clock(peak.hour)}.`} The rest of the day is a forecast, ending at ${values.at(-1)}.`}
      >
        <svg viewBox="0 0 800 280" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible fill-none">
          <defs>
            <linearGradient id="energy" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="rgba(76,125,255,.55)" />
              <stop offset="1" stopColor="rgba(76,125,255,0)" />
            </linearGradient>
          </defs>
          <path d="M0 56H800M0 140H800M0 224H800" stroke="rgba(255,255,255,.07)" />
          {/* The sun's path, for orientation only */}
          <path d="M0 266Q400 -150 800 266" stroke="rgba(244,227,181,.4)" strokeWidth="1.5" strokeDasharray="2 8" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path data-late d={`${past} L${here[0]} 280 L0 280Z`} fill="url(#energy)" />
          <path data-late d={future} stroke="rgba(160,185,255,.8)" strokeWidth="2" strokeDasharray="5 6" vectorEffect="non-scaling-stroke" />
          <path data-line d={past} pathLength="1" stroke="#E9EEFF" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ filter: "drop-shadow(0 0 8px rgba(120,160,255,.9))" }} />
        </svg>
        <div className="absolute inset-y-0 right-0 rounded-r-[10px] border-l border-dashed border-white/35 bg-linear-to-r from-blue/16 to-blue/4" style={{ left: pc(x(windDown)) }}>
          <span className="absolute top-2 right-full mr-2 whitespace-nowrap">Wind down</span>
        </div>
        {[["6 AM", 6], ["9", 9], ["12 PM", 12], ["3", 15], ["6", 18], ["9", 21]].map(([name, hour]) => (
          <span key={hour} className="absolute -bottom-5 -translate-x-1/2" style={{ left: pc(x(hour as number)) }}>
            {name}
          </span>
        ))}
        {now >= FROM && now <= FROM + SPAN && (
          <i data-late className="absolute -mt-[9px] -ml-[9px] size-[18px] rounded-full bg-amber shadow-[0_0_0_6px_rgba(242,165,65,.22),0_0_24px_rgba(242,165,65,.9)]" style={{ left: pc(x(now)), top: pc(y(valueAt(now))) }} />
        )}
        <div data-late hidden={climbing} className="absolute" style={{ left: pc(x(peak.hour)), top: pc(y(peak.v)) }}>
          <i className="absolute -top-1.5 -left-1.5 size-3 rounded-full bg-cream shadow-[0_0_0_4px_rgba(244,227,181,.22),0_0_16px_rgba(244,227,181,.9)]" />
          <span className="absolute -translate-x-1/2 -translate-y-[150%] rounded-full bg-cream px-2.5 py-[5px] text-xs font-semibold whitespace-nowrap text-cream-ink">Peak {Math.round(peak.v)}</span>
        </div>
      </Plot>
    </div>
  );
}
