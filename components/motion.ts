"use client";

import gsap from "gsap";
import { useLayoutEffect, useRef } from "react";

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs a GSAP entrance once on mount, and cleans it up. Skipped entirely with reduced motion. */
export function useEntrance<T extends Element>(animate: (el: T) => void) {
  const ref = useRef<T>(null);
  const run = useRef(animate);
  useLayoutEffect(() => {
    if (!ref.current || still()) return;
    const ctx = gsap.context(() => run.current(ref.current!));
    return () => ctx.revert();
  }, []);
  return ref;
}

export { gsap };
