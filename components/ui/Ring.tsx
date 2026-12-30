"use client";

import { gsap, useEntrance } from "@/components/motion";
import { tickRing } from "@/components/charts/geometry";
import type { ReactNode } from "react";

const ticks = tickRing(60, 66, 72, 100);

/** A score arc with a gradient stroke, a glow and a tick ring. Draws from zero. */
export function Ring({ value, label, children }: { value: number | null; label: string; children: ReactNode }) {
  const ref = useEntrance<HTMLDivElement>(() => {
    gsap.from("[data-arc]", { strokeDasharray: "0 100", duration: 1.6, ease: "expo.out", delay: 0.3 });
  });
  return (
    <div ref={ref} className="relative aspect-square w-full max-w-[210px] self-center">
      <svg viewBox="0 0 200 200" role="img" aria-label={label} className="size-full overflow-visible fill-none">
        <defs>
          <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#F4E3B5" />
            <stop offset=".55" stopColor="#7FA2FF" />
            <stop offset="1" stopColor="#3D63F5" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="84" stroke="rgba(255,255,255,.08)" strokeWidth="10" />
        {value != null && (
          <circle
            data-arc
            cx="100"
            cy="100"
            r="84"
            stroke="url(#ring)"
            strokeWidth="10"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${value} 100`}
            transform="rotate(-90 100 100)"
            style={{ filter: "drop-shadow(0 0 10px rgba(76,125,255,.9)) drop-shadow(0 0 22px rgba(76,125,255,.5))" }}
          />
        )}
        <path d={ticks} stroke="rgba(255,255,255,.28)" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
