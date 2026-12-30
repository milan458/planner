import type { ReactNode } from "react";
import { longDate } from "@/lib/date";
import { load, status } from "@/lib/server";
import { CardGrid } from "./CardGrid";
import { TopBar } from "./TopBar";

type Props = { verdict: ReactNode; fact: ReactNode; children: ReactNode };

/** One screen: its headline, then a 12-column card grid. */
export function Screen({ verdict, fact, children }: Props) {
  const { now } = load();
  const { text, tone } = status();
  return (
    <main className="flex min-w-0 flex-col gap-3.5">
      <TopBar verdict={verdict} fact={fact} date={now.date} dateLabel={longDate(now.date)} state={text} tone={tone} />
      <CardGrid>{children}</CardGrid>
    </main>
  );
}
