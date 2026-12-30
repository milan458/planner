"use client";

import { useLayoutEffect, useRef } from "react";
import { gsap, still } from "@/components/motion";

type Props = { value: number; digits?: number; /** Count up from zero on arrival. */ intro?: boolean; className?: string };

/** A figure that counts to its new value over 0.7 s. */
export function Count({ value, digits = 0, intro = false, className }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current!;
    const from = shown.current ?? (intro ? 0 : value);
    if (still() || from === value) {
      shown.current = value;
      el.textContent = value.toFixed(digits);
      return;
    }
    const state = { v: from };
    const tween = gsap.to(state, {
      v: value,
      duration: shown.current == null ? 1.6 : 0.7,
      delay: shown.current == null ? 0.3 : 0,
      ease: "expo.out",
      onUpdate: () => {
        shown.current = state.v;
        el.textContent = state.v.toFixed(digits);
      },
    });
    if (shown.current == null) el.textContent = from.toFixed(digits);
    return () => void tween.kill();
  }, [value, digits, intro]);

  return (
    <span className={className}>
      <span className="sr-only">{value.toFixed(digits)}</span>
      <span ref={ref} aria-hidden="true">
        {value.toFixed(digits)}
      </span>
    </span>
  );
}
