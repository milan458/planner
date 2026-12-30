import type { ReactNode } from "react";

/** What a card shows when there is nothing to show. Never a zero, never a guess. */
export function Gap({ children }: { children: ReactNode }) {
  return <p className="flex min-h-11 flex-1 items-center text-[13px] text-mut">{children}</p>;
}
