"use client";

import { useState } from "react";
import { gsap, useEntrance } from "@/components/motion";
import { hm } from "@/lib/format";
import { tickRing } from "./geometry";

type Props = { total: string; span: string; deep: number | null; rem: number | null; light: number | null; awake: number | null; when?: string };

const ticks = tickRing(48, 50, 54, 80);
const GAP = 3.5;

/** A night as a ring split into deep, REM and light, with the same split as a list. */
export function SleepDial({ total, span, deep, rem, light, awake, when = "Last night" }: Props) {
  const [on, setOn] = useState<string | null>(null);
  const stages = [
    { name: "Deep", minutes: deep, color: "var(--blue)" },
    { name: "REM", minutes: rem, color: "var(--mint)" },
    { name: "Light", minutes: light, color: "var(--cream)" },
    { name: "Awake", minutes: awake, color: "rgba(255,255,255,.2)" },
  ];
  const night = stages.reduce((sum, s) => sum + (s.minutes ?? 0), 0);
  const staged = deep != null && rem != null && light != null;
  let start = 0;
  const arcs = staged
    ? stages.slice(0, 3).map((s) => {
        const share = (s.minutes! / night) * 100;
        const arc = { ...s, start: start + GAP / 2, length: Math.max(0.1, share - GAP) };
        start += share;
        return arc;
      })
    : [];
  const picked = stages.find((s) => s.name === on);

  const ref = useEntrance<HTMLDivElement>(() => {
    gsap.from("[data-stage]", { strokeDasharray: "0 100", duration: 1.4, ease: "expo.out", delay: 0.5, stagger: 0.12 });
  });

  return (
    <div ref={ref} className="flex flex-1 flex-wrap items-center gap-[18px]">
      <div className="relative aspect-square w-[150px] flex-none max-phone:mx-auto">
        <svg
          viewBox="0 0 160 160"
          role="img"
          aria-label={`${when}: ${total} asleep, ${span}.${staged ? ` Deep ${hm(deep)}, REM ${hm(rem)}, light ${hm(light)}.` : ""}`}
          className="size-full overflow-visible fill-none"
        >
          <circle cx="80" cy="80" r="66" stroke="rgba(255,255,255,.08)" strokeWidth="9" />
          <g strokeWidth="9" strokeLinecap="round" transform="rotate(-90 80 80)">
            {arcs.map((a) => (
              <circle
                key={a.name}
                data-stage
                cx="80"
                cy="80"
                r="66"
                pathLength="100"
                stroke={a.color}
                strokeDasharray={`${a.length} 100`}
                strokeDashoffset={-a.start}
                opacity={on && on !== a.name ? 0.35 : 1}
                className="transition-opacity duration-200"
                style={{ pointerEvents: "stroke", filter: a.name === "Deep" ? "drop-shadow(0 0 8px rgba(76,125,255,.9))" : undefined }}
                onPointerEnter={() => setOn(a.name)}
                onPointerLeave={() => setOn(null)}
              />
            ))}
          </g>
          <path d={ticks} stroke="rgba(255,255,255,.3)" />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="num text-2xl">{picked ? hm(picked.minutes!) : total}</span>
          <span className="max-w-[84px] text-[11px] leading-[1.25] text-mut">{picked ? picked.name : span}</span>
        </div>
      </div>
      <dl className="flex min-w-[120px] flex-1 flex-col gap-2.5">
        {stages.map((s) => (
          <div key={s.name} className="flex justify-between gap-2.5 border-t-2 pt-2" style={{ borderColor: s.color }}>
            <dt className={s.name === "Awake" ? "text-mut" : ""}>{s.name}</dt>
            <dd className="font-bold">{s.minutes == null ? "–" : hm(s.minutes)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
