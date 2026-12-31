"use client";

import { clock } from "@/lib/date";
import { Plot } from "./Plot";

type Night = { date: string; bed: number | null; wake: number | null; tip: string; picked: boolean };

/** When you slept: one floating bar per night, from falling asleep at the top to waking at the bottom. */
export function RhythmChart({ nights, label }: { nights: Night[]; label: string }) {
  const times = nights.flatMap((n) => (n.bed == null || n.wake == null ? [] : [n.bed, n.wake]));
  const from = Math.floor(Math.min(...times) - 0.25);
  const to = Math.ceil(Math.max(...times) + 0.25);
  const y = (hour: number) => ((hour - from) / (to - from)) * 100;
  const step = Math.max(2, Math.ceil((to - from) / 5));
  const marks = Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step).filter((h) => y(h) <= 97);

  return (
    <div className="relative min-h-[170px] flex-1 text-[11px] text-mut">
      {marks.map((h) => (
        <div key={h} aria-hidden="true" className="absolute inset-x-0 flex items-start" style={{ top: `${y(h)}%` }}>
          <span className="w-11 flex-none">{clock(h).replace(":00", "")}</span>
          <i className="mt-1.5 flex-1 border-t border-white/7" />
        </div>
      ))}
      <Plot className="absolute! inset-0 left-12 flex gap-1.5 max-phone:gap-1" label={label} tips={nights.map((n, i) => ({ x: (i + 0.5) / nights.length, text: n.tip }))}>
        {nights.map((n) => (
          <div key={n.date} className="relative flex-1">
            {n.bed != null && n.wake != null && (
              <i className={`absolute inset-x-0 mt-1.5 rounded-full ${n.picked ? "bg-cream" : "bg-linear-to-b from-blue to-blue/45"}`} style={{ top: `${y(n.bed)}%`, height: `${y(n.wake) - y(n.bed)}%` }} />
            )}
          </div>
        ))}
      </Plot>
    </div>
  );
}
