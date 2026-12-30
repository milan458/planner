import type { ReactNode } from "react";
import { TopBar } from "./TopBar";

type Props = { verdict: string; fact: string; children: ReactNode };

/** One screen: its headline, then a 12-column card grid. */
export function Screen({ verdict, fact, children }: Props) {
  return (
    <main className="flex min-w-0 flex-col gap-3.5">
      <TopBar verdict={verdict} fact={fact} />
      <div className="grid grid-flow-row-dense grid-cols-12 gap-3.5 max-phone:grid-cols-1">{children}</div>
    </main>
  );
}
