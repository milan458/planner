"use client";

import { useState, type ReactNode } from "react";

export type Tip = { /** 0 at the left edge, 1 at the right. */ x: number; text: string };

type Props = {
  tips: Tip[];
  label: string;
  className?: string;
  children: ReactNode;
  onPoint?: (index: number | null) => void;
};

/** A chart area with a text description, a pointer crosshair and a value label. */
export function Plot({ tips, label, className = "", children, onPoint }: Props) {
  const [at, setAt] = useState<number | null>(null);
  const move = (index: number | null) => {
    setAt(index);
    onPoint?.(index);
  };
  const tip = at == null ? null : tips[at];

  return (
    <div
      role="img"
      aria-label={label}
      className={`relative touch-pan-y ${className}`}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - box.left) / box.width;
        let best = 0;
        tips.forEach((t, i) => {
          if (Math.abs(t.x - x) < Math.abs(tips[best]!.x - x)) best = i;
        });
        move(tips.length ? best : null);
      }}
      onPointerLeave={() => move(null)}
    >
      {children}
      {tip && (
        <>
          <div className="pointer-events-none absolute inset-y-0 z-10 w-px bg-white/50" style={{ left: `${tip.x * 100}%` }} />
          <div
            data-tip
            className="pointer-events-none absolute top-1 z-10 rounded-[10px] border border-line bg-bg/90 px-2.5 py-1 text-xs whitespace-nowrap"
            // Slides from left-aligned to right-aligned, so it never leaves the chart.
            style={{ left: `${tip.x * 100}%`, transform: `translateX(-${tip.x * 100}%)` }}
          >
            {tip.text}
          </div>
        </>
      )}
    </div>
  );
}
