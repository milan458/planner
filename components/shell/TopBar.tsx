"use client";

import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { sampleDay } from "@/lib/data/sample";
import { useShowcase } from "./Window";

/** Headline pattern: a short verdict in full ink, then the supporting fact in muted ink. */
export function TopBar({ verdict, fact }: { verdict: string; fact: string }) {
  const { on, set } = useShowcase();

  return (
    <header className="flex flex-wrap items-end justify-between gap-3 px-1 pt-1.5">
      <div>
        <div className="flex flex-wrap gap-1">
          <Chip>
            <time dateTime={sampleDay.dateTime}>{sampleDay.dateLabel}</time>
          </Chip>
          <Chip>Sample data</Chip>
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
