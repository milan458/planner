"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { tickRing } from "@/components/charts/geometry";
import { clock } from "@/lib/date";
import { hm } from "@/lib/format";
import { hoursInBed } from "@/lib/metrics";

type End = "bedtime" | "wake";
type Props = { bedtime: number; wake: number; onChange: (end: End, hour: number) => void };

const angle = (hour: number) => (hour / 24) * Math.PI * 2 - Math.PI / 2;
// Rounded, so the server and the browser write the same number.
const at = (hour: number, r = 84) => [100 + r * Math.cos(angle(hour)), 100 + r * Math.sin(angle(hour))].map((n) => Math.round(n * 100) / 100);
const wrap = (hour: number) => ((Math.round(hour * 4) / 4) % 24 + 24) % 24;
const minor = tickRing(48, 57, 63, 100);
const major = tickRing(12, 57, 67, 100);

/** A 24-hour ring. Drag either end, or use the arrow keys, in steps of 15 minutes. */
export function BedtimeDial({ bedtime, wake, onChange }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<End | null>(null);
  const hours = hoursInBed(bedtime, wake);
  const [bx, by] = at(bedtime);
  const [wx, wy] = at(wake);

  const onKey = (end: End, value: number) => (e: KeyboardEvent) => {
    const step = { ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25, PageUp: 1, PageDown: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    onChange(end, wrap(value + step));
  };
  const handle = (end: End, value: number, label: string, x: number, y: number) => (
    <g
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={24}
      aria-valuenow={value}
      aria-valuetext={clock(value)}
      transform={`translate(${x} ${y})`}
      className="cursor-grab outline-none [&:focus-visible>.halo]:stroke-cream"
      onKeyDown={onKey(end, value)}
      onPointerDown={(e) => {
        setDrag(end);
        svg.current!.setPointerCapture(e.pointerId);
      }}
    >
      <circle r="21" fill="transparent" />
      <circle className="halo" r="15" fill="none" stroke="transparent" strokeWidth="2" />
      <circle r="11" fill="var(--cream)" />
      {end === "bedtime" ? <path d="M-1-5a5.5 5.5 0 1 0 5 8a4.5 4.5 0 0 1-5-8" fill="var(--cream-ink)" /> : <circle r="3.6" fill="var(--cream-ink)" />}
    </g>
  );

  return (
    <div className="relative aspect-square w-full max-w-[210px]">
      <svg
        ref={svg}
        viewBox="0 0 200 200"
        className="size-full touch-none overflow-visible"
        onPointerMove={(e) => {
          if (!drag) return;
          const box = svg.current!.getBoundingClientRect();
          const a = Math.atan2(e.clientY - (box.top + box.height / 2), e.clientX - (box.left + box.width / 2));
          onChange(drag, wrap(((a + Math.PI / 2) / (Math.PI * 2)) * 24 + 24));
        }}
        onPointerUp={() => setDrag(null)}
        onPointerCancel={() => setDrag(null)}
      >
        <circle cx="100" cy="100" r="84" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="18" />
        <path d={`M${bx} ${by}A84 84 0 ${hours > 12 ? 1 : 0} 1 ${wx} ${wy}`} fill="none" stroke="var(--blue)" strokeWidth="18" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 10px rgba(76,125,255,.7))" }} />
        <path d={minor + major} stroke="rgba(255,255,255,.35)" />
        <g fill="var(--mut)" fontSize="10" textAnchor="middle" aria-hidden="true">
          <text x="100" y="50">12a</text>
          <text x="150" y="104">6a</text>
          <text x="100" y="156">12p</text>
          <text x="50" y="104">6p</text>
        </g>
        {handle("bedtime", bedtime, "Bedtime", bx!, by!)}
        {handle("wake", wake, "Wake time", wx!, wy!)}
      </svg>
      <span className="num pointer-events-none absolute inset-0 flex items-center justify-center text-[21px]">{hm(hours * 60)}</span>
    </div>
  );
}
