"use client";

import { straight, type Point } from "@/components/charts/geometry";
import { Plot } from "@/components/charts/Plot";
import type { Cup } from "@/lib/data/types";
import { clock } from "@/lib/date";
import { caffeineAt, eveningHour } from "@/lib/metrics";

const FROM = 6;
const TO = 26;
const x = (hour: number) => (Math.min(TO, Math.max(FROM, hour)) - FROM) / (TO - FROM);

type Props = { cups: Cup[]; bedtime: number; onRemove: (index: number) => void };

/** Caffeine through the day with a 5-hour half-life, up to and past bedtime. */
export function CaffeineChart({ cups, bedtime, onRemove }: Props) {
  const hours = Array.from({ length: (TO - FROM) * 4 + 1 }, (_, i) => FROM + i / 4);
  const top = Math.max(120, ...hours.map((h) => caffeineAt(cups, h))) * 1.2;
  const y = (mg: number) => 1 - mg / top;
  const line = straight(hours.map((h): Point => [x(h) * 300, y(caffeineAt(cups, h)) * 100]));
  const bed = eveningHour(bedtime);

  return (
    <div className="flex min-h-[110px] flex-1 flex-col gap-1">
      <div className="relative flex-1">
        <Plot
          className="absolute! inset-0"
          label={`Caffeine from 6 AM to 2 AM, estimated from ${cups.length} ${cups.length === 1 ? "cup" : "cups"}. About ${Math.round(caffeineAt(cups, bed))} milligrams left at ${clock(bedtime)}.`}
          tips={hours.map((h) => ({ x: x(h), text: `${clock(h)}  ·  ${Math.round(caffeineAt(cups, h))} mg` }))}
        >
          <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
            <path d={`${line}L300 100L0 100Z`} fill="rgba(76,125,255,.28)" />
            <path d={line} fill="none" stroke="#E9EEFF" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
            <path d="M0 100H300" stroke="rgba(255,255,255,.3)" vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="absolute inset-y-0 right-0 border-l border-dashed border-white/50 bg-white/8" style={{ left: `${x(bed) * 100}%` }} />
        </Plot>
        {cups.map((cup, i) => (
          <button
            key={`${i}-${cup.t}-${cup.mg}`}
            type="button"
            aria-label={`Remove ${cup.mg} milligrams at ${clock(cup.t)}`}
            onClick={() => onRemove(i)}
            className="absolute z-20 -mt-[22px] -ml-[22px] flex size-11 items-center justify-center rounded-full"
            style={{ left: `${x(cup.t) * 100}%`, top: `${y(caffeineAt(cups, cup.t)) * 100}%` }}
          >
            <svg viewBox="-9 -9 18 18" aria-hidden="true" className="size-[22px]">
              <circle r="9" fill="var(--cream)" />
              <path d="M-4-3h7v4a3.5 3.5 0 0 1-7 0zM3-2h2v3H3" fill="none" stroke="var(--cream-ink)" strokeWidth="1.3" />
            </svg>
          </button>
        ))}
      </div>
      <div aria-hidden="true" className="relative h-4 text-[11px] text-mut">
        {[["8a", 8], ["12p", 12], ["4p", 16], ["8p", 20], ["12a", 24]].map(([name, h]) => (
          <span key={h} className="absolute -translate-x-1/2" style={{ left: `${x(h as number) * 100}%` }}>
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}
