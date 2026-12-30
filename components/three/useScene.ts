"use client";

import { useEffect, useRef, useState } from "react";
import { still } from "@/components/motion";

type Scenes = typeof import("./scene");

/**
 * Loads the 3D code, then builds the scene once the cards have settled, so its
 * set-up work cannot make the entrance stutter. `flat` is true when 3D is unavailable.
 */
export function useScene<T extends { dispose(): void }>(build: (scenes: Scenes, canvas: HTMLCanvasElement) => T, key: unknown) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<T>(null);
  const [flat, setFlat] = useState(false);
  const builder = useRef(build);
  useEffect(() => {
    builder.current = build;
  });

  useEffect(() => {
    let live = true;
    const settled = new Promise((done) => setTimeout(done, still() ? 0 : 1300));
    Promise.all([import("./scene"), settled])
      .then(([scenes]) => {
        if (!live) return;
        scene.current = builder.current(scenes, canvas.current!);
        canvas.current!.style.opacity = "1";
      })
      .catch(() => live && setFlat(true));
    return () => {
      live = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [key]);

  return { canvas, scene, flat };
}
