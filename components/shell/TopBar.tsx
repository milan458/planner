"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { useShowcase } from "./Window";

export type BarProps = { date: string; dateLabel: string; state: string; tone: "plain" | "warn" };
type Props = BarProps & { verdict: ReactNode; fact: ReactNode };

/** Headline pattern: a short verdict in full ink, then the supporting fact in muted ink. */
export function TopBar({ verdict, fact, date, dateLabel, state, tone }: Props) {
  const { on, set } = useShowcase();

  return (
    <header className="flex flex-wrap items-end justify-between gap-3 px-1 pt-1.5">
      <div className="min-w-0">
        <div className="flex flex-wrap gap-1">
          <Chip>
            <time dateTime={date}>{dateLabel}</time>
          </Chip>
          <Chip tone={tone}>{state}</Chip>
        </div>
        <h1 className="mt-2 font-display text-[clamp(24px,2.6vw,32px)] leading-[1.1] font-medium tracking-[-.02em]">
          {verdict} <span className="font-normal text-mut">{fact}</span>
        </h1>
      </div>
      <Button variant="ghost" onClick={() => set(!on)}>
        {on ? "Back to flat" : "Showcase view"}
      </Button>
    </header>
  );
}
