"use client";

import { useEffect, useRef } from "react";
import { useScene } from "./useScene";

/** One pill behind each supplement tile. A pill hops and spins when it is taken. */
export function Pills({ taken }: { taken: boolean[] }) {
  const shown = useRef(taken);
  const { canvas, scene, flat } = useScene((scenes, el) => {
    const pills = scenes.createPills(el, taken.length);
    shown.current.forEach((t, i) => pills.set(i, t, false));
    return pills;
  }, taken.length);

  useEffect(() => {
    taken.forEach((t, i) => t !== shown.current[i] && scene.current?.set(i, t, true));
    shown.current = taken;
  }, [taken, scene]);

  if (flat) {
    return (
      <div data-flat aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-2 gap-2.5">
        {taken.map((t, i) => (
          <svg key={i} viewBox="0 0 100 100" className="mx-auto h-3/4 transition-transform" style={{ transform: `scale(${t ? 0.72 : 1})` }}>
            {flatPills[i]}
          </svg>
        ))}
      </div>
    );
  }
  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full opacity-0 transition-opacity duration-500" />;
}

const half = (upper: string, lower: string) => (
  <g transform="rotate(-35 50 50)">
    <path d="M36 50V32a14 14 0 0 1 28 0V50Z" fill={upper} />
    <path d="M36 50V68a14 14 0 0 0 28 0V50Z" fill={lower} />
  </g>
);
const flatPills = [
  half("var(--cream)", "#F4F7FB"),
  <circle key="t" cx="50" cy="50" r="22" fill="#F4F7FB" />,
  <ellipse key="s" cx="50" cy="50" rx="27" ry="16" fill="var(--mint)" transform="rotate(20 50 50)" />,
  half("#F4F7FB", "var(--blue)"),
];
