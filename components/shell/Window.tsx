"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const Showcase = createContext<{ on: boolean; set: (on: boolean) => void } | null>(null);

export function useShowcase() {
  const value = useContext(Showcase);
  if (!value) throw new Error("useShowcase must be used inside <Window>");
  return value;
}

/** The glass app window. Showcase tilts it for presenting; it changes no data. */
export function Window({ children }: { children: ReactNode }) {
  const [on, set] = useState(false);

  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && set(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on]);

  return (
    <Showcase value={{ on, set }}>
      <div className="relative flex min-h-screen items-center justify-center p-[18px] perspective-[2200px]">
        <div
          data-showcase={on}
          className="window grid w-full max-w-[1440px] grid-cols-[228px_minmax(0,1fr)] gap-3.5 rounded-window border border-line p-3.5 max-shell:grid-cols-[minmax(0,1fr)]"
        >
          {children}
        </div>
      </div>
    </Showcase>
  );
}
