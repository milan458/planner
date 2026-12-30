import type { ReactNode } from "react";
import { longDate } from "@/lib/date";
import { load, status } from "@/lib/server";
import { CardGrid } from "./CardGrid";
import { TopBar } from "./TopBar";

type Props = { verdict: ReactNode; fact: ReactNode; children: ReactNode };

/** The top bar's date and data state, for screens that draw their own headline. */
export function barProps() {
  const { now } = load();
  const { text, tone } = status();
  return { date: now.date, dateLabel: longDate(now.date), state: text, tone };
}

/** One screen: its headline, then a 12-column card grid. */
export function Screen({ verdict, fact, children }: Props) {
  return (
    <main className="flex min-w-0 flex-col gap-3.5">
      <TopBar verdict={verdict} fact={fact} {...barProps()} />
      <CardGrid>{children}</CardGrid>
    </main>
  );
}
