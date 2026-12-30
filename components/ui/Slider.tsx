"use client";

import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<"input">, "type" | "value" | "min" | "max" | "onChange"> & { min: number; max: number; value: number; onValue: (value: number) => void };

/** A range input with a visible thumb and focus ring. Number keys set it directly. */
export function Slider({ min, max, value, onValue, ...props }: Props) {
  return (
    <input
      {...props}
      type="range"
      min={min}
      max={max}
      value={value}
      className="slider"
      style={{ "--fill": `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
      onChange={(e) => onValue(Number(e.target.value))}
      onKeyDown={(e) => {
        const n = Number(e.key);
        if (e.key.trim() && n >= min && n <= max) onValue(n);
      }}
    />
  );
}
