"use client";

import { useEffect, useId, useRef } from "react";
import type { VesselKind } from "./scene";
import { useScene } from "./useScene";

/** A water glass or protein shaker, filled to `level` (0 to 1). Flat drawing when 3D is unavailable. */
export function Vessel({ kind, level }: { kind: VesselKind; level: number }) {
  const now = useRef(level);
  const { canvas, scene, flat } = useScene((scenes, el) => {
    const vessel = scenes.createVessel(el, el.closest<HTMLElement>("[data-card]") ?? el, kind);
    vessel.setLevel(now.current, true);
    return vessel;
  }, kind);

  useEffect(() => {
    if (now.current === level) return;
    now.current = level;
    scene.current?.setLevel(level, false);
  }, [level, scene]);

  return flat ? <FlatVessel kind={kind} level={level} /> : <canvas ref={canvas} aria-hidden="true" className="pointer-events-none size-full opacity-0 transition-opacity duration-500" />;
}

function FlatVessel({ kind, level }: { kind: VesselKind; level: number }) {
  const clip = useId();
  const shape = kind === "glass" ? "M18 20H102L90 148H30Z" : "M26 38H94L86 148H34Z";
  const top = kind === "glass" ? 20 : 38;
  const y = 148 - level * (148 - top - 6);
  return (
    <svg data-flat viewBox="0 0 120 160" aria-hidden="true" className="size-full">
      <clipPath id={clip}>
        <path d={shape} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width="120" height="160" fill="rgba(255,255,255,.1)" />
        <rect y={y} width="120" height="160" fill={kind === "glass" ? "var(--blue)" : "#F4F7FB"} />
        <rect y={y} width="120" height="2" fill="#DDE7FF" />
      </g>
      <path d={shape} fill="none" stroke="rgba(255,255,255,.4)" strokeWidth="2" strokeLinejoin="round" />
      {kind === "shaker" && (
        <>
          <rect x="66" y="6" width="16" height="12" rx="3" fill="#F4F7FB" />
          <rect x="20" y="16" width="80" height="22" rx="5" fill="var(--cream)" />
        </>
      )}
    </svg>
  );
}
